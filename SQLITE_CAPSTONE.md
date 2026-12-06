# SQLite capstone: Save cities

Add a **Saved cities** list to Weather Lab. A user can save a city selected from search, reload their saved list, and remove a city. The list must survive a full server stop and restart. Build this after completing the AI-assisted feature.

Start from your completed feature branch. Check that you have committed and pushed that work, then create a separate branch.

```sh
git branch --show-current
git status --short
git switch -c capstone/sqlite-saved-cities
```

Use a current Node.js 22 release (22.13.0 or later on the 22 line) or a newer supported major version. Use the built-in [`node:sqlite` module](https://nodejs.org/api/sqlite.html). The server creates a file-backed database on first launch. Use a location such as `data/weather.sqlite` for normal runs and let tests supply a temporary database path. Ignore the generated database directory in Git and commit the schema initialization code. Run the capstone with `node server.js --demo` and keep the database local to the Node server.

## API contract to implement

A saved city contains `id` (the integer ID returned by location search), `name`, `region`, `country`, `latitude`, and `longitude`. The browser sends those fields from its selected search result. Store the city ID as a unique key. Validate the body on the server, including a positive integer ID, a nonblank name, string region and country (which may be empty), and finite numeric coordinates within the weather API's ranges. Use prepared statements with bound values when interacting with SQLite.

| Operation | Request | Success | Expected errors |
| --- | --- | --- | --- |
| `GET /api/saved-cities` | No body | `200` with `{ "cities": [...] }`, ordered by ID ascending. A new database returns an empty list. | |
| `POST /api/saved-cities` | JSON body with the six city fields | `201` with the saved city object | `400` for invalid JSON or invalid fields, `409` if the city is already saved |
| `DELETE /api/saved-cities/{id}` | City ID in the path | `204` with an empty body | `400` for an invalid ID, `404` if the city is absent |

Use `{ "error": "…" }` for error responses. Extend the method handling in `server.js` so that each route accepts the documented methods. Keep all existing weather operations available. Add request, response, and error schemas to `openapi.js`. Update the existing documentation smoke test to check that the original operations and the three new operations are present. One path can have both a GET and a POST operation.

## Build and verify one stage at a time

Use the [review and commit step in the README](README.md#work-through-the-exercises-in-order) to review and commit each stage. Use the prompts in sequence and record your own evidence in the workbook.

### 1. Plan the schema and contract

Write down the column types, key, file location, and how a first launch creates the table. Choose a sample city from the demo search to use throughout your verification.

> AI prompt: “Help me review a SQLite schema and the Saved cities API contract. Ask me which field uniquely identifies a city, what should happen on a second save, and how I can demonstrate persistence. Keep this step to planning.”

### 2. Add the database layer

Write tests that create a temporary database, save a city, close and reopen the same file, read the city back, and remove it. Implement the database access needed for those tests. Confirm that a fresh file starts empty.

> AI prompt: “Help me add only the local SQLite layer and its tests. Use our agreed schema, prepared statements, and a temporary on-disk file for the reopen test. Show me the test failure before the implementation and have me verify that the same record is present after reopening the file.”

### 3. Add the APIs and try them in Swagger UI

Add the routes and HTTP tests. Cover creation, listing, deletion, an invalid request, a duplicate save, and deletion of an absent city. Use a temporary file per test or test group so your tests can run without touching your normal saved cities. Update the OpenAPI document and use **Try it out** to save, list, and delete a city. Inspect status codes and response bodies.

> AI prompt: “Help me add and document the three Saved cities operations and their HTTP tests. Keep the existing weather routes available and leave the browser code for the next step. Guide me through executing all three new operations in Swagger UI and ask me for the actual status and response for each.”

### 4. Connect the frontend and prove persistence

Add controls to save the selected location and remove saved cities. Load the saved list when the page opens, update it after successful changes, and show a readable message if a request fails. Save a city in the browser and reload the page. Then stop Node with Ctrl+C, start it again with the same command, and verify that the city remains. Remove the city and restart again to verify that the deletion persists.

> AI prompt: “Help me connect the saved-cities UI to the tested endpoints. Ask me to verify a save, a reload, a full server restart, and a delete followed by another restart. Help me test an error case and explain which observation demonstrates SQLite persistence.”

### 5. Push and check your evidence

```sh
git push -u origin capstone/sqlite-saved-cities
git log -3 --oneline
```

In your fork on GitHub.com, open the capstone branch. Verify that the commits show the database layer, API and contract, and frontend integration stages. Open the changed-files view and check that generated SQLite files were omitted. Submit your capstone branch URL, test command and results, observed Swagger responses, and restart evidence alongside your existing assignment submission.

> AI prompt: “Guide me through checking my capstone branch and diffs on GitHub.com. Ask me to point out the schema and tests, the new API operations, and the UI changes. Help me check that no generated database file was committed. Ask for my local restart evidence before concluding that persistence works.”
