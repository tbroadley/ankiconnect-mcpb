# AnkiConnect MCPB

A Model Context Protocol (MCP) server bundle that enables Claude Desktop to interact with Anki through AnkiConnect. This MCPB provides tools for managing Anki cards: adding, editing, moving, and deleting cards directly from Claude Desktop.

## Features

- **Add Notes**: Create new Anki cards with custom fields and tags
- **Update Notes**: Edit existing card fields
- **Delete Notes**: Remove one or more cards from Anki
- **Move Cards**: Transfer cards between decks
- **List Decks**: Get all available deck names
- **List Models**: Get all available note type/model names

## Prerequisites

1. **Anki**: Install Anki from [apps.ankiweb.net](https://apps.ankiweb.net/)
2. **AnkiConnect Add-on**: Install AnkiConnect in Anki:
   - Open Anki
   - Go to `Tools` > `Add-ons` > `Get Add-ons...`
   - Enter code `2055492159` and install
   - Restart Anki
3. **Node.js**: Node.js 18.0 or higher (for native `fetch` support)
4. **Claude Desktop**: Install Claude Desktop from [claude.ai](https://claude.ai)

## Installation

### 1. Install Dependencies

The MCPB uses Node.js built-in modules only, so no additional npm packages are required. However, if you want to develop or test locally:

```bash
# No npm install needed - uses Node.js built-in modules
```

### 2. Create MCPB Bundle

If you have the MCPB CLI tool installed:

```bash
npm install -g @anthropic-ai/mcpb
mcpb pack
```

This will create an `ankiconnect-mcpb.mcpb` file.

Alternatively, you can manually create the bundle:
1. Create a zip file containing:
   - `server/index.js`
   - `manifest.json`
   - `package.json`
2. Rename the zip file to have a `.mcpb` extension

### 3. Install in Claude Desktop

1. Open Claude Desktop
2. Go to `Settings` > `Extensions` or `Settings` > `MCP Servers`
3. Click `Install Extension` or `Add Server`
4. Select the `.mcpb` file you created
5. Follow the installation prompts

Alternatively, you can double-click the `.mcpb` file if Claude Desktop is set as the default handler.

### 4. Configure Claude Desktop

After installation, the MCP server should be automatically configured based on the manifest.json. The server runs:
- **Command**: `node`
- **Args**: `server/index.js`
- **Working Directory**: The directory where you installed the MCPB

## Usage

Once installed, Claude Desktop will have access to the following tools:

### anki_add_note

Add a new card to Anki.

**Parameters:**
- `deckName` (string, required): Name of the deck
- `modelName` (string, required): Note type/model name (e.g., "Basic", "Basic (and reversed card)")
- `fields` (object, required): Dictionary of field names and values
- `tags` (array, optional): List of tags to add

**Example:**
```json
{
  "deckName": "Default",
  "modelName": "Basic",
  "fields": {
    "Front": "What is the capital of France?",
    "Back": "Paris"
  },
  "tags": ["geography", "capitals"]
}
```

### anki_update_note

Update the fields of an existing note.

**Parameters:**
- `noteId` (integer, required): ID of the note to update
- `fields` (object, required): Dictionary of field names and new values

**Example:**
```json
{
  "noteId": 1234567890,
  "fields": {
    "Back": "Updated answer"
  }
}
```

### anki_delete_notes

Delete one or more notes from Anki.

**Parameters:**
- `noteIds` (array, required): List of note IDs to delete

**Example:**
```json
{
  "noteIds": [1234567890, 1234567891]
}
```

### anki_move_cards

Move cards to a different deck.

**Parameters:**
- `cardIds` (array, required): List of card IDs to move
- `targetDeck` (string, required): Name of the target deck

**Example:**
```json
{
  "cardIds": [1234567890],
  "targetDeck": "New Deck"
}
```

### anki_get_deck_names

Get a list of all deck names in Anki.

**Parameters:** None

### anki_get_model_names

Get a list of all note type/model names in Anki.

**Parameters:** None

## Testing

### Test AnkiConnect Connection

Before using the MCP server, verify that AnkiConnect is running:

1. Start Anki
2. Open a web browser and navigate to `http://localhost:8765`
3. You should see a message indicating AnkiConnect is running

### Test the MCP Server

You can test the server manually by sending JSON-RPC requests:

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}' | node server/index.js
```

Or test a tool call:

```bash
echo '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"anki_get_deck_names","arguments":{}}}' | node server/index.js
```

## Troubleshooting

### AnkiConnect Not Responding

- Ensure Anki is running
- Verify AnkiConnect add-on is installed and enabled
- Check that AnkiConnect is accessible at `http://localhost:8765`
- Restart Anki if needed

### MCP Server Not Working

- Verify Node.js is installed and accessible (version 18.0 or higher)
- Check that Node.js is in your PATH: `node --version`
- Ensure the server script has execute permissions
- Check Claude Desktop logs for error messages

### Tool Execution Errors

- Verify the deck name exists (use `anki_get_deck_names`)
- Verify the model name exists (use `anki_get_model_names`)
- Check that note IDs and card IDs are valid
- Ensure required fields are provided for the note type

## Development

### Project Structure

```
ankiconnect-mcpb/
├── server/
│   └── index.js          # Main MCP server implementation
├── manifest.json          # MCPB manifest file
├── package.json          # Node.js package configuration
├── README.md             # This file
└── .gitignore
```

### AnkiConnect API

This MCP server communicates with AnkiConnect using HTTP POST requests (via Node.js `fetch`) to `http://localhost:8765`. The AnkiConnect API uses the following format:

```json
{
  "action": "actionName",
  "version": 6,
  "params": {...}
}
```

For more information about AnkiConnect actions, see the [AnkiConnect documentation](https://github.com/FooSoft/anki-connect).

## License

This project is provided as-is for use with Claude Desktop and AnkiConnect.

## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests.

