---

name: get_asset
title: Look at a picture
description: "The get_asset tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Look at a picture the user attached to a response or a "start a thread" request. Pass thread (from get_responses, where each item lists its images) or request (from the wake message), and the asset name. Returns the image itself. Call help with topics ["images"].

## Parameters

### asset

The asset name, such as 3fa9c1d20b7e.jpg.

### thread

The thread the response is on.

### request

The request id, for a picture sent with one.
