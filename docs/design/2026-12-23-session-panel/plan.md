# Plan

1. `/panel?to=<session>` shows Home filtered to that session; `/panel/w/<id>` shows its pages.
2. The composer is bound to the session and keeps its own draft. No picker.
3. `GET /api/sessions/<id>` tells the panel its session: known, ended or unknown.
4. The `panel_url` tool gives an agent its own session's address.
5. Dark tokens apply to the panel only.
