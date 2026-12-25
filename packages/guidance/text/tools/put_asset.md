---

name: put_asset
title: Upload a picture
description: "The put_asset tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Upload one picture (png, jpg, gif, webp or svg, up to 5 MB) to a thread as base64. It is checked like a file=: the bytes must be the type the name gives, and an SVG is made canonical. Returns the asset name; show it with <Image asset="…" alt="…" />. Use it when you cannot give the server a file path. Call help with topics ["images"].

## Parameters

### thread

Thread id, for example billing-service.

### name

The file name with its extension, such as shot.png.

### base64

The file's bytes, base64 encoded.
