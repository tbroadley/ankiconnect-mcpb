#!/usr/bin/env node
/**
 * MCP server for AnkiConnect integration.
 * Provides tools for managing Anki cards through AnkiConnect API.
 */

const readline = require('readline');

// AnkiConnect API endpoint
const ANKICONNECT_URL = 'http://localhost:8765';
const ANKICONNECT_VERSION = 6;

/**
 * Make a request to AnkiConnect API.
 * @param {string} action - The AnkiConnect action to perform
 * @param {object} params - Optional parameters for the action
 * @returns {Promise<object>} Response from AnkiConnect
 */
async function ankiRequest(action, params = null) {
  const payload = {
    action: action,
    version: ANKICONNECT_VERSION
  };
  
  if (params) {
    payload.params = params;
  }
  
  try {
    const response = await fetch(ANKICONNECT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    return { error: error.message };
  }
}

class MCPServer {
  constructor() {
    this.initialized = false;
  }
  
  async handleRequest(request) {
    const method = request.method;
    const params = request.params || {};
    const requestId = request.id;
    
    if (method === 'initialize') {
      return this.handleInitialize(requestId, params);
    } else if (method === 'tools/list') {
      return this.handleToolsList(requestId);
    } else if (method === 'tools/call') {
      return await this.handleToolsCall(requestId, params);
    } else if (method === 'ping') {
      return { jsonrpc: '2.0', id: requestId, result: {} };
    } else {
      return {
        jsonrpc: '2.0',
        id: requestId,
        error: { code: -32601, message: `Method not found: ${method}` }
      };
    }
  }
  
  handleInitialize(requestId, params) {
    this.initialized = true;
    return {
      jsonrpc: '2.0',
      id: requestId,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {}
        },
        serverInfo: {
          name: 'ankiconnect-mcpb',
          version: '1.0.0'
        }
      }
    };
  }
  
  handleToolsList(requestId) {
    const tools = [
      {
        name: 'anki_add_note',
        description: 'Add a new note (card) to Anki. Creates a card in the specified deck with the given fields and optional tags.',
        inputSchema: {
          type: 'object',
          properties: {
            deckName: {
              type: 'string',
              description: 'Name of the deck to add the note to'
            },
            modelName: {
              type: 'string',
              description: 'Name of the note type/model (e.g., "Basic", "Basic (and reversed card)")'
            },
            fields: {
              type: 'object',
              description: 'Dictionary of field names and values for the note',
              additionalProperties: { type: 'string' }
            },
            tags: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional list of tags to add to the note',
              default: []
            }
          },
          required: ['deckName', 'modelName', 'fields']
        }
      },
      {
        name: 'anki_update_note',
        description: 'Update/edit the fields of an existing note in Anki.',
        inputSchema: {
          type: 'object',
          properties: {
            noteId: {
              type: 'integer',
              description: 'ID of the note to update'
            },
            fields: {
              type: 'object',
              description: 'Dictionary of field names and new values to update',
              additionalProperties: { type: 'string' }
            }
          },
          required: ['noteId', 'fields']
        }
      },
      {
        name: 'anki_delete_notes',
        description: 'Delete one or more notes from Anki.',
        inputSchema: {
          type: 'object',
          properties: {
            noteIds: {
              type: 'array',
              items: { type: 'integer' },
              description: 'List of note IDs to delete'
            }
          },
          required: ['noteIds']
        }
      },
      {
        name: 'anki_move_cards',
        description: 'Move cards between decks in Anki.',
        inputSchema: {
          type: 'object',
          properties: {
            cardIds: {
              type: 'array',
              items: { type: 'integer' },
              description: 'List of card IDs to move'
            },
            targetDeck: {
              type: 'string',
              description: 'Name of the target deck to move cards to'
            }
          },
          required: ['cardIds', 'targetDeck']
        }
      },
      {
        name: 'anki_get_deck_names',
        description: 'Get a list of all deck names in Anki.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'anki_list_note_types',
        description: 'Get detailed information about all note types/models in Anki, including field names for each type.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'anki_search_cards',
        description: 'Search for existing cards/notes by text. Returns notes that contain the search text in any field. Supports Anki search syntax (e.g., "text", fieldname:"text", re:pattern).',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query text. Can be plain text or Anki search syntax (e.g., "exact text", Front:*text*, re:pattern)'
            },
            includeDetails: {
              type: 'boolean',
              description: 'If true, returns full note details including fields and tags. If false, returns only note IDs.',
              default: true
            }
          },
          required: ['query']
        }
      },
      {
        name: 'anki_bulk_update_notes',
        description: 'Update multiple notes in a single call. Each note can have different field updates. Returns a summary of successful and failed updates.',
        inputSchema: {
          type: 'object',
          properties: {
            updates: {
              type: 'array',
              description: 'Array of update objects, each containing noteId and fields to update',
              items: {
                type: 'object',
                properties: {
                  noteId: {
                    type: 'integer',
                    description: 'ID of the note to update'
                  },
                  fields: {
                    type: 'object',
                    description: 'Dictionary of field names and new values to update',
                    additionalProperties: { type: 'string' }
                  }
                },
                required: ['noteId', 'fields']
              }
            }
          },
          required: ['updates']
        }
      }
    ];
    
    return {
      jsonrpc: '2.0',
      id: requestId,
      result: { tools }
    };
  }
  
  async handleToolsCall(requestId, params) {
    const toolName = params.name;
    const arguments_ = params.arguments || {};
    
    try {
      let result;
      
      if (toolName === 'anki_add_note') {
        result = await this.toolAddNote(arguments_);
      } else if (toolName === 'anki_update_note') {
        result = await this.toolUpdateNote(arguments_);
      } else if (toolName === 'anki_delete_notes') {
        result = await this.toolDeleteNotes(arguments_);
      } else if (toolName === 'anki_move_cards') {
        result = await this.toolMoveCards(arguments_);
      } else if (toolName === 'anki_get_deck_names') {
        result = await this.toolGetDeckNames(arguments_);
      } else if (toolName === 'anki_list_note_types') {
        result = await this.toolListNoteTypes(arguments_);
      } else if (toolName === 'anki_search_cards') {
        result = await this.toolSearchCards(arguments_);
      } else if (toolName === 'anki_bulk_update_notes') {
        result = await this.toolBulkUpdateNotes(arguments_);
      } else {
        return {
          jsonrpc: '2.0',
          id: requestId,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        };
      }
      
      return {
        jsonrpc: '2.0',
        id: requestId,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        }
      };
    } catch (error) {
      return {
        jsonrpc: '2.0',
        id: requestId,
        error: {
          code: -32000,
          message: `Tool execution error: ${error.message}`
        }
      };
    }
  }
  
  async toolAddNote(args) {
    const deckName = args.deckName;
    const modelName = args.modelName;
    const fields = args.fields || {};
    const tags = args.tags || [];
    
    if (!deckName || !modelName || !fields || Object.keys(fields).length === 0) {
      return { error: 'Missing required parameters: deckName, modelName, and fields are required' };
    }
    
    const note = {
      deckName: deckName,
      modelName: modelName,
      fields: fields,
      tags: tags,
      options: {
        allowDuplicate: false
      }
    };
    
    const response = await ankiRequest('addNote', { note });
    
    if (response.error) {
      return { error: response.error };
    } else if (response.result !== undefined) {
      return { noteId: response.result, success: true };
    } else {
      return { error: 'Unexpected response from AnkiConnect', response: response };
    }
  }
  
  async toolUpdateNote(args) {
    const noteId = args.noteId;
    const fields = args.fields || {};
    
    if (!noteId || !fields || Object.keys(fields).length === 0) {
      return { error: 'Missing required parameters: noteId and fields are required' };
    }
    
    const response = await ankiRequest('updateNoteFields', {
      note: {
        id: noteId,
        fields: fields
      }
    });
    
    if (response.error) {
      return { error: response.error };
    } else if (response.result !== undefined) {
      return { success: true, result: response.result };
    } else {
      return { error: 'Unexpected response from AnkiConnect', response: response };
    }
  }
  
  async toolBulkUpdateNotes(args) {
    const updates = args.updates || [];
    
    if (!updates || !Array.isArray(updates) || updates.length === 0) {
      return { error: 'Missing required parameter: updates must be a non-empty array' };
    }
    
    const results = [];
    let successCount = 0;
    let failureCount = 0;
    
    for (const update of updates) {
      const noteId = update.noteId;
      const fields = update.fields || {};
      
      // Validate each update object
      if (!noteId || !fields || Object.keys(fields).length === 0) {
        results.push({
          noteId: noteId || null,
          success: false,
          error: 'Missing required parameters: noteId and fields are required'
        });
        failureCount++;
        continue;
      }
      
      // Call AnkiConnect to update the note
      const response = await ankiRequest('updateNoteFields', {
        note: {
          id: noteId,
          fields: fields
        }
      });
      
      if (response.error) {
        results.push({
          noteId: noteId,
          success: false,
          error: response.error
        });
        failureCount++;
      } else if (response.result !== undefined) {
        results.push({
          noteId: noteId,
          success: true,
          result: response.result
        });
        successCount++;
      } else {
        results.push({
          noteId: noteId,
          success: false,
          error: 'Unexpected response from AnkiConnect',
          response: response
        });
        failureCount++;
      }
    }
    
    return {
      success: true,
      totalCount: updates.length,
      successCount: successCount,
      failureCount: failureCount,
      results: results
    };
  }
  
  async toolDeleteNotes(args) {
    const noteIds = args.noteIds || [];
    
    if (!noteIds || !Array.isArray(noteIds) || noteIds.length === 0) {
      return { error: 'Missing required parameter: noteIds must be a non-empty array' };
    }
    
    const response = await ankiRequest('deleteNotes', { notes: noteIds });
    
    if (response.error) {
      return { error: response.error };
    } else if (response.result !== undefined) {
      return { success: true, deletedCount: noteIds.length, result: response.result };
    } else {
      return { error: 'Unexpected response from AnkiConnect', response: response };
    }
  }
  
  async toolMoveCards(args) {
    const cardIds = args.cardIds || [];
    const targetDeck = args.targetDeck;
    
    if (!cardIds || !Array.isArray(cardIds) || cardIds.length === 0 || !targetDeck) {
      return { error: 'Missing required parameters: cardIds and targetDeck are required' };
    }
    
    const response = await ankiRequest('changeDeck', {
      cards: cardIds,
      deck: targetDeck
    });
    
    if (response.error) {
      return { error: response.error };
    } else if (response.result !== undefined) {
      return { success: true, movedCount: cardIds.length, result: response.result };
    } else {
      return { error: 'Unexpected response from AnkiConnect', response: response };
    }
  }
  
  async toolGetDeckNames(args) {
    const response = await ankiRequest('deckNames');
    
    if (response.error) {
      return { error: response.error };
    } else if (response.result !== undefined) {
      return { decks: response.result, count: response.result.length };
    } else {
      return { error: 'Unexpected response from AnkiConnect', response: response };
    }
  }
  
  async toolListNoteTypes(args) {
    // First, get all model names
    const modelNamesResponse = await ankiRequest('modelNames');
    
    if (modelNamesResponse.error) {
      return { error: modelNamesResponse.error };
    }
    
    if (modelNamesResponse.result === undefined) {
      return { error: 'Unexpected response from AnkiConnect', response: modelNamesResponse };
    }
    
    const modelNames = modelNamesResponse.result;
    const noteTypes = [];
    
    // For each model, get its field names
    for (const modelName of modelNames) {
      const fieldNamesResponse = await ankiRequest('modelFieldNames', { modelName: modelName });
      
      if (fieldNamesResponse.error) {
        // If field lookup fails for a specific model, still include it but note the error
        noteTypes.push({
          name: modelName,
          fields: [],
          error: `Failed to get fields: ${fieldNamesResponse.error}`
        });
      } else if (fieldNamesResponse.result !== undefined) {
        noteTypes.push({
          name: modelName,
          fields: fieldNamesResponse.result
        });
      } else {
        // Unexpected response for field names, but still include the model
        noteTypes.push({
          name: modelName,
          fields: [],
          error: 'Unexpected response when getting field names'
        });
      }
    }
    
    return {
      noteTypes: noteTypes,
      count: noteTypes.length
    };
  }
  
  async toolSearchCards(args) {
    const query = args.query;
    const includeDetails = args.includeDetails !== false; // Default to true
    
    if (!query || typeof query !== 'string') {
      return { error: 'Missing required parameter: query must be a non-empty string' };
    }
    
    // First, find notes matching the query
    const findResponse = await ankiRequest('findNotes', { query });
    
    if (findResponse.error) {
      return { error: findResponse.error };
    }
    
    const noteIds = findResponse.result || [];
    
    if (noteIds.length === 0) {
      return { 
        query: query,
        noteIds: [],
        count: 0,
        message: 'No notes found matching the query'
      };
    }
    
    // If includeDetails is true, get full note information
    if (includeDetails) {
      const notesInfoResponse = await ankiRequest('notesInfo', { notes: noteIds });
      
      if (notesInfoResponse.error) {
        // If notesInfo fails, still return the note IDs
        return {
          query: query,
          noteIds: noteIds,
          count: noteIds.length,
          error: `Found ${noteIds.length} notes but failed to get details: ${notesInfoResponse.error}`
        };
      }
      
      const notes = notesInfoResponse.result || [];
      
      // Format the notes for easier use
      const formattedNotes = notes.map(note => ({
        noteId: note.noteId,
        modelName: note.modelName,
        tags: note.tags || [],
        fields: Object.fromEntries(
          Object.entries(note.fields || {}).map(([key, value]) => [key, value.value || ''])
        ),
        cards: note.cards || []
      }));
      
      return {
        query: query,
        noteIds: noteIds,
        count: noteIds.length,
        notes: formattedNotes
      };
    } else {
      // Just return the note IDs
      return {
        query: query,
        noteIds: noteIds,
        count: noteIds.length
      };
    }
  }
  
  run() {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: false
    });
    
    rl.on('line', async (line) => {
      if (!line.trim()) {
        return;
      }
      
      try {
        const request = JSON.parse(line);
        const response = await this.handleRequest(request);
        
        if (response) {
          console.log(JSON.stringify(response));
        }
      } catch (error) {
        const errorResponse = {
          jsonrpc: '2.0',
          id: null,
          error: {
            code: error instanceof SyntaxError ? -32700 : -32603,
            message: error instanceof SyntaxError ? `Parse error: ${error.message}` : `Internal error: ${error.message}`
          }
        };
        console.log(JSON.stringify(errorResponse));
      }
    });
  }
}

// Run the server
const server = new MCPServer();
server.run();

