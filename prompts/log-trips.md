# Log your trips into Passport with an AI agent

Copy the prompt below into any AI agent or chatbot, add your trips where
marked, and send. It writes a `.travel` file; open
[Passport](https://travel.siv19.dev/passport) and use **↑ Import** to load
it. Nothing is uploaded: the file is read by your browser and every place
goes through the same import checks as any other file.

The site extracts the fenced block below, so keep it the only `text` block.

---

```text
Turn my trip list into a Passport ".travel" file (JSON) that I can import
at https://travel.siv19.dev/passport. The format is documented at
https://github.com/sivab193/travel#data-model.

Write exactly one JSON document, no comments, shaped like this:

{
  "format": "travel",
  "version": 1,
  "profile": { "name": "<my name>", "home": "<ISO code of my home>" },
  "trips": [ { "id": "t_1", "name": "Japan 2024", "color": null } ],
  "visits": [
    { "id": "v_1", "place": "JP", "year": 2024, "month": 11,
      "status": "visited", "mode": "flight", "tripId": "t_1", "notes": "" }
  ],
  "settings": { "theme": "aurora" }
}

Rules:
- "place" is an ISO code: a country as ISO 3166-1 alpha-2 ("JP", "GB",
  "AE"), or an Indian or US state as ISO 3166-2 ("IN-KL", "US-CA").
  Use the state code when I name an Indian or US city (Austin -> US-TX,
  Kochi -> IN-KL); everywhere else use the country code.
- One visit per place per trip, in the order I travelled. Going back to
  the same place later is a new visit.
- "status": visited, lived (I lived there), transit (layover or passing
  through) or wishlist (want to go).
- "mode" is how I ARRIVED: flight, train, car, bus, ship, cycle or walk.
- "year" and "month" (1-12) only when I gave them. Leave them out rather
  than guess; undated visits are kept but not counted in distance.
- Group visits into "trips" only when I describe a trip; otherwise leave
  "tripId" out.
- If anything is ambiguous (which Georgia, which year), ask me before
  writing the file. Never invent a trip I didn't mention.
- Then list back to me every place you used, with its code, so I can check.

My trips:
<write your trips here, in any form: "Lived in Kerala until 2019, moved
to Austin, flew to Tokyo Nov 2024 via Singapore, drove to Yosemite...">
```
