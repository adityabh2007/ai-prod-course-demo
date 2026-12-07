# Add AI to Weather Lab

In the [main assignment](README.md), the user searches by city name. Now we will start with what the weather feels like and ask a model which Indian city fits. We will build four versions of the same feature. Do them in order so you can see what changes at each step.

Use a small city catalog with one or two sentences about each city's typical weather. For example, Shillong can have cool, misty hills, Jaipur can have hot, dry stretches, and Mumbai can have warm, humid weather and heavy monsoon rain. Include several different climates. The model ranks cities from the catalog by how well they fit the clues. To see today's conditions, use the original weather search in live mode.

## Set up your branch and API key

If you are building the exercises yourself, start from your completed Weather Lab branch and run `git switch -c feature/ai-weather`. Read this guide from the course reference branch `ai-integration`. Open the reference code after trying each exercise. If you are testing the finished example, use `ai-integration` with the commands below.

1. Check that you have Node.js 22 or later with `node --version`.
2. Create your own key in the [OpenAI API dashboard](https://platform.openai.com/api-keys). Your API project needs access to the model and available API credits or billing. Each successful exercise can use API credits.
3. Copy [.env.example](.env.example) into a file named `.env`. When building from the earlier branch, copy the example from the reference branch and add the [ignore rules](.gitignore) before creating your local `.env`.
4. Open `.env` in your editor and put your key after `OPENAI_API_KEY=`. The example uses `gpt-4.1-mini`. Keep your real key out of Git, the browser code, your workbook and prompts you share. Run `git check-ignore .env` and look for `.env` in the output.

```sh
cp .env.example .env
git check-ignore .env
# Add your API key in your editor, then start the server:
node --env-file=.env server.js --demo
```

Open <http://127.0.0.1:3000>. Demo mode uses fixed data for the original weather dashboard. The four AI requests still use the live OpenAI API. Keep the server running while you make requests in another terminal. Restart it after changing server code or `.env`. If port 3000 is busy, start with `PORT=3001` before the Node command and update the URLs.

## 1. Turn a weather description into one answer

Start with the sentence “Cool hills, mist in the morning, and frequent rain.” Write down which three cities you would consider and which you would pick first.

1. Create `POST /api/ai/text`. Read a `text/plain` request body, trim it and accept 1 to 2,000 characters. Return HTTP 400 for a blank description.
2. From the Node server, call the [Responses API](https://developers.openai.com/api/docs/api-reference/responses/create) with `fetch`. Read the key from `process.env.OPENAI_API_KEY` and send it in the Authorization header. Put the city catalog and ranking instructions in `instructions`, and the student's description in an `input_text` part.
3. Use [structured output](https://developers.openai.com/api/docs/guides/structured-outputs) to request three ranked `{ city, reason }` entries. Check that they are distinct and in your catalog, then return one JSON response with `{ bestMatch, candidates }`. Take `bestMatch` from the first candidate.
4. Add a labelled description box and a button in the browser. Show a loading message, then the best match and the ranked list with reasons. Show an error if the request fails.

```sh
curl -sS http://127.0.0.1:3000/api/ai/text \
  -H 'Content-Type: text/plain' \
  --data-binary 'Cool hills, mist in the morning, and frequent rain.'
```

Check that you get three distinct cities and that `bestMatch.city` equals the first candidate. Try blank input with `--data-binary ''` and add `-i` to see the 400 status. Try describing a hot, dry afternoon and compare the reasons.

> AI prompt: “Help me implement one text-to-JSON request in my Node server. Show me where the city instructions go and where the description goes. Give me a curl command for valid and blank input. Use a placeholder for my API key.”

## 2. Stream the answer while it is being written

Reuse the same input and city catalog. This time the browser should display text as it arrives.

1. Create `POST /api/ai/stream` with the same text input checks. Ask for a plain-text best match and ranked candidates, and set `stream: true` in the provider request.
2. Read the [provider stream](https://developers.openai.com/api/docs/guides/streaming-responses) as lines. Forward the text from each `response.output_text.delta` using `res.write()`. End on `response.completed`. Handle failures and interrupted streams.
3. Add a streaming option to the browser form. Read the response body with a reader and a `TextDecoderStream`. Append each piece to the result as it arrives.

```sh
curl -sS -N http://127.0.0.1:3000/api/ai/stream \
  -H 'Content-Type: text/plain' \
  --data-binary 'Cool hills, mist in the morning, and frequent rain.'
```

Watch for text arriving before the request ends. `-N` turns off curl's output buffering. Compare the terminal and browser behavior. If the answer arrives all at once, check whether your server collects all the pieces before writing them or whether your browser uses `response.text()`.

> AI prompt: “Help me stream text from the Responses API through my Node server to my page. Explain why a network chunk might contain only part of an event. Show me how to watch the output using curl.”

## 3. Find cities from a weather photo

Pick a photo you can share with the API provider that shows rain, haze, bright sun, or another recognizable condition. Write down what weather clues are actually visible.

1. Create `POST /api/ai/image`. Accept raw JPEG, PNG or WebP bytes up to 5 MiB. Check the media type and the file signature before making the provider call.
2. Convert the bytes to base64 and send a data URL as an [`input_image`](https://developers.openai.com/api/docs/guides/images-vision). Ask for the same ranked JSON result as in exercise 1. Tell the model to match visible weather clues to typical conditions in the catalog.
3. Add a labelled file picker. Send the selected file as the body and use its MIME type for the Content-Type header. Use the same result view as the first exercise.

In the second terminal, use your own JPEG path in place of `./weather.jpg`. For a PNG, use `image/png` and the path to that file.

```sh
curl -sS http://127.0.0.1:3000/api/ai/image \
  -H 'Content-Type: image/jpeg' --data-binary @./weather.jpg
```

Check whether the reasons refer to details you can see. Try sending plain text while claiming it is a JPEG and check for HTTP 400. Try an unsupported Content-Type and check for HTTP 415.

> AI prompt: “Help me reuse my ranking code with a photo input. Trace the bytes from the file picker to the base64 data URL. Show me how to test one valid photo and one rejected upload.”

## 4. Find cities from a poem PDF

Write a short poem and export it as a PDF. For example, include wet rooftops, hills disappearing in fog and cold hands around a cup of tea. Leave out city names so you can check whether the response follows the imagery.

1. Create `POST /api/ai/poem`. Accept raw PDF bytes up to 5 MiB and check the PDF signature.
2. Send the PDF as an [`input_file`](https://developers.openai.com/api/docs/guides/file-inputs) with a filename and base64 file data. Ask the model to use the poem's weather imagery and return the ranked JSON result. Ask it to explain uncertainty when the poem offers few weather clues.
3. Add a PDF option to the form. Reuse the file upload and result display from the previous exercise.

Replace `./poem.pdf` with the location of your exported file.

```sh
curl -sS http://127.0.0.1:3000/api/ai/poem \
  -H 'Content-Type: application/pdf' --data-binary @./poem.pdf
```

Try a second poem with strong sun and dry wind. Compare the clues and the best match. Send a non-PDF file with the PDF header and check that the server rejects it before contacting OpenAI.

> AI prompt: “Help me send a poem PDF to the model without saving it on my server. Show me what changes from the photo exercise and help me test that a renamed text file is rejected.”

## Check and commit your work

After each exercise, record the command, the response status, an example result, and one error you checked. Model wording and rankings can vary, so test the response shape and whether the reasons fit the evidence. Try each mode in the browser as well as with curl.

Run `node --test` from the repository root. Check that the original weather search and Swagger UI still work. Review `git status --short` and your diff, and commit each feature separately. The [reference server](ai.js) contains the model calls, and [the reference browser code](ai-browser.js) connects the form to all four endpoints.
