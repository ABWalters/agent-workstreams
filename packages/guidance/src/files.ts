/// <reference path="./md.d.ts" />
// Every guidance file, imported as text so the same code runs under Bun, in the Worker bundle and in
// a built package. A new file goes here too; a test fails when one on disk is missing from this list.

import helpAsking from "../text/help/asking.md" with { type: "text" }
import helpBlocks from "../text/help/blocks.md" with { type: "text" }
import helpCode from "../text/help/code.md" with { type: "text" }
import helpDiagrams from "../text/help/diagrams.md" with { type: "text" }
import helpFiles from "../text/help/files.md" with { type: "text" }
import helpImages from "../text/help/images.md" with { type: "text" }
import helpLimits from "../text/help/limits.md" with { type: "text" }
import helpListening from "../text/help/listening.md" with { type: "text" }
import helpMarkdown from "../text/help/markdown.md" with { type: "text" }
import helpMessages from "../text/help/messages.md" with { type: "text" }
import helpNudges from "../text/help/nudges.md" with { type: "text" }
import helpRequirements from "../text/help/requirements.md" with { type: "text" }
import helpResponses from "../text/help/responses.md" with { type: "text" }
import helpSvg from "../text/help/svg.md" with { type: "text" }
import helpWork from "../text/help/work.md" with { type: "text" }
import helpWorkflow from "../text/help/workflow.md" with { type: "text" }
import answersEvent from "../text/hints/answers-event.md" with { type: "text" }
import archived from "../text/hints/archived.md" with { type: "text" }
import listenSteps from "../text/hints/listen-steps.md" with { type: "text" }
import nudge from "../text/hints/nudge.md" with { type: "text" }
import outdated from "../text/hints/outdated.md" with { type: "text" }
import peek from "../text/hints/peek.md" with { type: "text" }
import routing from "../text/hints/routing.md" with { type: "text" }
import title from "../text/hints/title.md" with { type: "text" }
import upkeep from "../text/hints/upkeep.md" with { type: "text" }
import wake from "../text/hints/wake.md" with { type: "text" }
import instructionsPanel from "../text/instructions/panel.md" with { type: "text" }
import instructionsServer from "../text/instructions/server.md" with { type: "text" }
import toolArchiveThread from "../text/tools/archive_thread.md" with { type: "text" }
import toolAttachFile from "../text/tools/attach_file.md" with { type: "text" }
import toolCreateThread from "../text/tools/create_thread.md" with { type: "text" }
import toolDeleteThread from "../text/tools/delete_thread.md" with { type: "text" }
import toolFinishThread from "../text/tools/finish_thread.md" with { type: "text" }
import toolGetAsset from "../text/tools/get_asset.md" with { type: "text" }
import toolGetPage from "../text/tools/get_page.md" with { type: "text" }
import toolGetResponses from "../text/tools/get_responses.md" with { type: "text" }
import toolHelp from "../text/tools/help.md" with { type: "text" }
import toolListThreads from "../text/tools/list_threads.md" with { type: "text" }
import toolMoveBlock from "../text/tools/move_block.md" with { type: "text" }
import toolNotify from "../text/tools/notify.md" with { type: "text" }
import toolPanelUrl from "../text/tools/panel_url.md" with { type: "text" }
import toolPutAsset from "../text/tools/put_asset.md" with { type: "text" }
import toolPutBlock from "../text/tools/put_block.md" with { type: "text" }
import toolPutBlocks from "../text/tools/put_blocks.md" with { type: "text" }
import toolRemoveBlock from "../text/tools/remove_block.md" with { type: "text" }
import toolRenameThread from "../text/tools/rename_thread.md" with { type: "text" }
import toolReplyToComment from "../text/tools/reply_to_comment.md" with { type: "text" }
import toolResolveComments from "../text/tools/resolve_comments.md" with { type: "text" }
import toolSetState from "../text/tools/set_state.md" with { type: "text" }
import toolUnarchiveThread from "../text/tools/unarchive_thread.md" with { type: "text" }

// The order here is the order the help tool lists its topics in.
export const FILES = {
  "instructions/server": instructionsServer,
  "instructions/panel": instructionsPanel,
  "hints/routing": routing,
  "hints/peek": peek,
  "hints/listen-steps": listenSteps,
  "hints/nudge": nudge,
  "hints/outdated": outdated,
  "hints/title": title,
  "hints/upkeep": upkeep,
  "hints/archived": archived,
  "hints/wake": wake,
  "hints/answers-event": answersEvent,
  "help/workflow": helpWorkflow,
  "help/blocks": helpBlocks,
  "help/requirements": helpRequirements,
  "help/work": helpWork,
  "help/messages": helpMessages,
  "help/markdown": helpMarkdown,
  "help/limits": helpLimits,
  "help/asking": helpAsking,
  "help/responses": helpResponses,
  "help/files": helpFiles,
  "help/listening": helpListening,
  "help/nudges": helpNudges,
  "help/images": helpImages,
  "help/svg": helpSvg,
  "help/diagrams": helpDiagrams,
  "help/code": helpCode,
  "tools/help": toolHelp,
  "tools/create_thread": toolCreateThread,
  "tools/get_page": toolGetPage,
  "tools/put_block": toolPutBlock,
  "tools/put_blocks": toolPutBlocks,
  "tools/remove_block": toolRemoveBlock,
  "tools/reply_to_comment": toolReplyToComment,
  "tools/resolve_comments": toolResolveComments,
  "tools/move_block": toolMoveBlock,
  "tools/notify": toolNotify,
  "tools/set_state": toolSetState,
  "tools/finish_thread": toolFinishThread,
  "tools/get_responses": toolGetResponses,
  "tools/put_asset": toolPutAsset,
  "tools/get_asset": toolGetAsset,
  "tools/list_threads": toolListThreads,
  "tools/rename_thread": toolRenameThread,
  "tools/archive_thread": toolArchiveThread,
  "tools/unarchive_thread": toolUnarchiveThread,
  "tools/delete_thread": toolDeleteThread,
  "tools/panel_url": toolPanelUrl,
  "tools/attach_file": toolAttachFile,
} as const

export type GuidanceName = keyof typeof FILES
export type HelpName = Extract<GuidanceName, `help/${string}`>
// A tool's name as the MCP surface knows it (its file is tools/<name>).
type Tool<T> = T extends `tools/${infer N}` ? N : never
export type ToolName = Tool<GuidanceName>
