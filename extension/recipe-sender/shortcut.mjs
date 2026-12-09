// Native Shortcuts fields that accept text use an attributed string; fields
// that accept a list or file use a variable attachment to preserve its type.
import { pathToFileURL } from "node:url";
export const origin = "https://weekly-meal-planning-alpha.vercel.app";
export function makeShortcut() {
  const actions = [];
  let index = 0;
  const uuid = () => "C59E25D3-A537-4516-8BFB-" + String(++index).padStart(12, "0");
  function action(id, params = {}, output) {
    const UUID = output && uuid();
    actions.push({ WFWorkflowActionIdentifier: id.includes("com.apple.") ? id : "is.workflow.actions." + id,
      WFWorkflowActionParameters: UUID ? { ...params, UUID } : params });
    return UUID && { Type: "ActionOutput", OutputUUID: UUID, OutputName: output };
  }
  const variable = Value => ({ WFSerializationType: "WFTextTokenAttachment", Value });
  function text(...parts) {
    let string = "";
    const attachmentsByRange = {};
    for (const part of parts) {
      if (typeof part === "string") string += part;
      else { attachmentsByRange["{" + string.length + ", 1}"] = part; string += "\uFFFC"; }
    }
    return { WFSerializationType: "WFTextTokenString", Value: { string, attachmentsByRange } };
  }
  const write = (...parts) => action("gettext", { WFTextActionText: text(...parts) }, "Text");
  const show = (...parts) => action("showresult", { Text: text(...parts) });
  function ifValue(value, yes, no) {
    const GroupingIdentifier = uuid();
    action("conditional", { GroupingIdentifier, WFControlFlowMode: 0, WFCondition: 100, WFInput: { Type: "Variable", Variable: variable(value) } });
    yes();
    if (no) { action("conditional", { GroupingIdentifier, WFControlFlowMode: 1 }); no(); }
    return action("conditional", { GroupingIdentifier, WFControlFlowMode: 2 }, "If Result");
  }
  function addresses(items, picker) {
    const GroupingIdentifier = uuid();
    action("repeat.each", { GroupingIdentifier, WFControlFlowMode: 0, WFInput: variable(items) });
    const item = { Type: "Variable", VariableName: "Repeat Item" };
    if (picker) write({ ...item, Aggrandizements: [{ Type: "WFPropertyVariableAggrandizement", PropertyName: "url", PropertyUserInfo: "url" }] });
    else {
      const kind = action("getitemtype", { WFInput: variable(item) }, "Type");
      const isPage = action("text.match", { text: text(kind), WFMatchTextPattern: "(?i)^Safari Web\\s?Page$" }, "Matches");
      ifValue(isPage,
        () => action("properties.safariwebpage", { WFContentItemPropertyName: "Page URL", WFInput: variable(item) }, "Page URL"),
        () => write({ ...item, Aggrandizements: [{ Type: "WFCoercionVariableAggrandizement", CoercionItemClass: "WFURLContentItem" }] }));
    }
    return action("repeat.each", { GroupingIdentifier, WFControlFlowMode: 2 }, "Repeat Results");
  }
  const key = action("gettext", { WFTextActionText: "" }, "Shortcut Key");
  function send(links, openInbox) {
    const body = write(key, "\n", links);
    const receipt = action("downloadurl", { WFURL: origin + "/api/recipe-inbox", WFHTTPMethod: "POST", WFHTTPBodyType: "File", WFRequestVariable: variable(body) }, "Contents of URL");
    const saved = action("text.match", { text: text(receipt),
      WFMatchTextPattern: "^(?:Added [1-9][0-9]* recipe links? to your Weekwise inbox|Already in your Weekwise inbox or recipes)\\.\\s*$" }, "Matches");
    ifValue(saved, () => {
      if (openInbox) {
        // Only navigate after the POST succeeds. No key or recipe URLs in Safari history.
        const destination = action("url", { WFURLActionURL: text(origin + "/#recipe-inbox") }, "URL");
        action("openurl", { WFInput: variable(destination) });
      } else {
        action("notification", { WFNotificationActionTitle: "Weekwise", WFNotificationActionBody: text(receipt), WFNotificationActionSound: false });
      }
    }, () => show("Weekwise could not confirm delivery.\n", receipt));
  }
  const incoming = { Type: "ExtensionInput" };
  const valid = rows => action("text.match", { text: text(rows), WFMatchTextPattern: "(?im)^https?://[^\\s<>]+$" }, "Matches");
  const shared = ifValue(incoming, () => valid(addresses(incoming, false)), () => action("nothing"));
  const rows = ifValue(shared, () => write(shared), () => {
    const tabs = action("com.apple.mobilesafari.TabEntity", {}, "Tabs");
    const chosen = action("choosefromlist", { WFInput: variable(tabs), WFSelectMultiple: true,
      WFChooseFromListActionPrompt: "Choose the recipe tabs to send" }, "Chosen Item");
    valid(addresses(chosen, true));
  });
  ifValue(rows, () => {
    const links = write(rows);
    ifValue(key, () => {
      const menu = uuid(), stay = "Just send", open = "Send and open Weekwise";
      action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 0, WFMenuPrompt: text("Recipe links:\n", links), WFMenuItems: [stay, open] });
      action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 1, WFMenuItemTitle: stay });
      send(links, false);
      action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 1, WFMenuItemTitle: open });
      send(links, true);
      action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 2 });
    }, () => show("Not saved. Pair this shortcut with a key from Weekwise > Add recipe > Set up sharing."));
  }, () => show("Not sent. Share a recipe webpage from Safari or run the shortcut and select its tab."));
  return {
    WFWorkflowClientVersion: "3030.0.4", WFWorkflowMinimumClientVersion: 900,
    WFWorkflowIcon: { WFWorkflowIconStartColor: 463140863, WFWorkflowIconGlyphNumber: 59511 },
    WFWorkflowTypes: ["ActionExtension"], WFWorkflowHasShortcutInputVariables: true,
    WFWorkflowInputContentItemClasses: ["WFSafariWebPageContentItem", "WFURLContentItem"],
    WFWorkflowNoInputBehavior: { Name: "WFWorkflowNoInputBehaviorContinue" },
    WFWorkflowImportQuestions: [{ ActionIndex: 0, Category: "Parameter", ParameterKey: "WFTextActionText", DefaultValue: "",
      Text: "Paste your private Weekwise shortcut key. Both options need it. Find it under Add recipe > Set up sharing in Weekwise." }],
    WFWorkflowActions: actions
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(makeShortcut()));
