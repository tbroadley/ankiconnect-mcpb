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
        name: 'anki_get_model_names',
        description: 'Get a list of all note type/model names in Anki.',
        inputSchema: {
          type: 'object',
          properties: {}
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
      } else if (toolName === 'anki_get_model_names') {
        result = await this.toolGetModelNames(arguments_);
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
  
  async toolGetModelNames(args) {
    const response = await ankiRequest('modelNames');
    
    if (response.error) {
      return { error: response.error };
    } else if (response.result !== undefined) {
      return { models: response.result, count: response.result.length };
    } else {
      return { error: 'Unexpected response from AnkiConnect', response: response };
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

