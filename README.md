# Weather Lab

A Node.js weather dashboard and an API debugging assignment. Search for a city to see current conditions and a three-day forecast. The sky changes with the weather.

Use the [student workbook](Weather%20Lab%20Student%20Workbook.docx) to record observations, test results, and reflections as you work.

## Run the app

Follow [Git and GitHub for Weather Lab](GIT_GUIDE.md) to fork, clone, and create your debugging branch. From the cloned folder, start the app.

```sh
node server.js --demo
```

> AI prompt: “Guide me through starting Weather Lab in demo mode. Give me one command at a time. Ask me what I see in the terminal and after searching for New Delhi. Help me run the starter test in another terminal and explain what it covers.”

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Search for **New Delhi**, **Singapore**, **Oslo**, **Cairo**, or **Lucknow** to see the sample weather scenes. Demo dates and values are fixed. Use demo mode throughout the exercises and keep the server running while you make requests from a separate terminal.

For live forecasts, stop the server with Ctrl+C and run `node server.js`. This uses the free non-commercial [Open-Meteo forecast](https://open-meteo.com/en/docs) and [geocoding](https://open-meteo.com/en/docs/geocoding-api) APIs and requires internet access. No API key, npm install, or build step is needed. If port 3000 is busy, set `PORT` to another free port and update the URLs below.

## Explore the API in Swagger UI

With the demo server running, open [Swagger UI](http://127.0.0.1:3000/docs). Before changing any code, expand all four operations and record each HTTP method, path, purpose, and query parameters in your workbook. Pick one operation, choose **Try it out**, enter any required parameters, and select **Execute**. Record the actual response status and one JSON field. What does the documentation tell you that you still need a real request to verify?

> AI prompt: “Walk me through expanding the operations in my local Swagger UI and executing one request. Ask me to report each method, path, purpose, and parameter from the screen. Help me compare the documented response with the status and body I actually receive.”

Swagger UI loads its browser assets from jsDelivr. If you are offline, read the [OpenAPI specification](http://127.0.0.1:3000/openapi.json) and use the README requests to check the local server.

## API contract

The browser sends HTTP requests to the Node server, which calls the weather provider and returns JSON. A contract describes the inputs and outputs that the browser and server agree on.

| GET endpoint | Query parameters | Successful response |
| --- | --- | --- |
| `/api/health` | None | `{ status, mode }` |
| `/api/locations` | `q` of 2–80 characters after trimming | `{ locations: [{ id, name, region, country, latitude, longitude }] }`. A search with no matches returns an empty array. |
| `/api/current` | `lat`, `lon`, optional `units` | `{ temperature, unit, weatherCode, windSpeed, windUnit, windGust, windGustUnit }` |
| `/api/forecast` | Same as current conditions | `{ unit, days: [{ date, weatherCode, high, low }] }`. Each row describes one local calendar date. |

Latitude must be a nonblank number from −90 to 90 and longitude a nonblank number from −180 to 180. Zero is valid. Temperature units are `celsius` (default) and `fahrenheit`. Wind speed stays in km/h. Invalid input returns HTTP 400 with `{ error }`. Provider failures return HTTP 502 with the same error shape.

Current weather gust fields are `null` when the provider does not return gust data.

`index.html` contains the browser code, `style.css` controls presentation, `server.js` serves the page and API, and `weather.js` connects to Open-Meteo or supplies demo data.

## Work through the exercises in order

The starter contains three deliberate bugs. Run `node --test` before editing. The smoke test checks server health and whether the documentation is served. For **each** exercise, reproduce the bug, write a test that fails for the expected reason, make the smallest fix, then rerun your test and the existing suite. Record the request, the observed and expected result, and the failed and passing test output. Commit each completed exercise separately. Restart the running server after changing app code.

Use this prompt sequence for **each** exercise. Replace the bracketed text and finish one step before using the next prompt.

1. **Observe**. “Help me reproduce Exercise [number] using the README. Ask me for the request, actual result, and expected result. Ask one question that helps me narrow down the source. Hold off on editing.”
2. **Test**. “Help me write only a regression test for [observed behavior]. Explain which assertion should fail before the fix and why this test layer is appropriate. Have me run it and share the failure.”
3. **Fix**. “Given [failing assertion and evidence], help me make the smallest app change that fixes it. Keep the regression test and other exercises intact. Ask me to rerun the test, the suite, and the original reproduction.”
4. **Review and commit**. “Help me read the diff, decide what belongs in this commit, and verify that the new test covers the observed bug. Ask for my test results before suggesting a commit message.” Follow the Git guide and record the commit ID.

### 1. Reject a missing coordinate value

```sh
curl -i 'http://127.0.0.1:3000/api/current?lat=&lon=77.21'
```

Compare the status with the API contract. What is the difference between an omitted query parameter, an empty string, and zero before and after numeric conversion?

Add HTTP regression cases for both weather endpoints. Cover a blank or whitespace-only coordinate, a missing coordinate, and explicit zero. Adapt the temporary-server pattern in `test/smoke.test.js`. Check status and JSON shape so the test catches an invalid request being treated as success.

### 2. Keep each day's low with its date

```sh
curl -sS 'http://127.0.0.1:3000/api/forecast?lat=28.61&lon=77.21'
```

Compare the three lows with the demo provider's daily arrays. Trace how separate arrays of dates, highs, and lows become rows. In Celsius, the second day's low should be 19 and the third day's low should be 18.

Write a regression test that checks each date and its low in order. Use demo mode or inject a provider through `createApp({ provider })` with distinct values for each day. Avoid identical fixture values, which can hide an indexing bug.

### 3. Make the temperature selector reach the API

Search for New Delhi, open the browser's Network panel, and switch to Fahrenheit. Inspect the query string and both response bodies. Compare with this direct call.

```sh
curl -sS 'http://127.0.0.1:3000/api/current?lat=28.61&lon=77.21&units=fahrenheit'
```

Write a browser regression test that searches for New Delhi, selects Fahrenheit, and checks that the current temperature reads `70°F` and the forecast displays Fahrenheit too. Wait for the weather to render after the unit change. A direct HTTP test alone bypasses the client behavior where the bug occurs. If your class uses Playwright, start your test at the demo URL and use the visible form labels to interact with the page. Document the exact setup and command for your browser test in your fork.

## Add your own feature with AI

Follow the Git guide to push and verify your debugging branch on GitHub.com, then create a feature branch from its latest commit.

```sh
git push -u origin assignment/api-debugging
git switch -c feature/YOUR-FEATURE
```

Choose a feature that needs a visible UI change, a backend change, and a request or response change connecting them. For example, add an optional wind gust readout using the current-conditions endpoint. Fill in this placeholder in your fork's README before prompting AI.

- **My feature:** Show the current wind gust speed alongside wind speed.
- **Acceptance example:** After searching for New Delhi, current conditions show both wind speed and gust speed with their units.
- **API contract:** `/api/current` adds `windGust` and `windGustUnit`, mapped from the provider's current wind-gust value and units; update the OpenAPI response schema.
- **Regression test:** An HTTP test verifies the gust fields are returned, and a browser test verifies the API value appears in current conditions instead of a temporary sample value.

> AI prompt: “Help me turn [feature idea] into one testable acceptance example. Ask me what the user does, what they see, what API field or input changes, and what a test should catch. Keep this step to planning.”

Use the prompts below one at a time. Review the diff and run the relevant checks after every change. Commit each stage before starting the next. Keep the existing four endpoint contracts compatible unless your acceptance criteria explicitly call for a change. Update `openapi.js` as part of your backend commit if the contract changes.

1. **Frontend**. “Implement only the frontend for [feature]. Change `index.html` and `style.css` as needed. Use a temporary sample value to demonstrate the UI. Leave API requests and backend code for later. Show me how to verify the visible change.”
2. **Backend**. “Implement the API contract for [feature]. Change the Node backend and add a deterministic HTTP test for the new behavior. Leave the browser code alone. Show me the HTTP request and expected response.”
3. **Integration**. “Connect the existing UI for [feature] to the API contract we added. Remove the temporary sample value. Verify the user flow, including what happens when the new data is unavailable. Add or update a browser test.”

If AI proposes several unrelated edits, ask it to narrow the diff. Write down what you accepted or changed and explain why the final request and response match.

Use the Git guide to push your feature branch and verify its commits and comparison on GitHub.com. Submit links to both branches in your fork, the debugging notes and test commands, and the three feature commits with the prompts you used.

## Final capstone: Save cities with SQLite

After completing your AI-assisted feature, add a [local SQLite Saved cities feature](SQLITE_CAPSTONE.md) on a new branch. Build and test the database layer, add and document the list, save, and delete APIs, then connect the UI. Use Swagger UI to verify the API contract and restart the server to verify that saves and deletions persist. Record your results and GitHub.com checks in the workbook.

## Verification commands

```sh
node --test
```

Run the Node tests from the repository root. The starter test opens its own temporary port and needs no running server or internet access. Run any browser regression tests using the command documented in your fork.
