import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  HOME_WIDGETS,
  defaultHomeWidgets,
  moveHomeWidget,
  parseHomeWidgets,
} from "../src/theme/home-widgets";

void test("widget layout preserves existing destinations and saved settings without duplicating widgets", () => {
  const initial = defaultHomeWidgets();
  assert.deepEqual(
    initial.map(({ id }) => id),
    HOME_WIDGETS.map(({ id }) => id),
  );
  const saved = [...initial]
    .reverse()
    .map((widget) =>
      widget.id === "cards" ? { ...widget, visible: false, size: "wide" } : widget,
    );
  assert.deepEqual(parseHomeWidgets(JSON.stringify({ version: 1, widgets: saved })), saved);
  assert.deepEqual(
    parseHomeWidgets(JSON.stringify({ version: 1, widgets: [...saved, ...saved] })),
    initial,
  );
  assert.deepEqual(parseHomeWidgets(JSON.stringify({ version: 2, widgets: saved })), initial);
  assert.deepEqual(parseHomeWidgets("{"), initial);
});

void test("accessible move controls respect the list edges and leave the original layout intact", () => {
  const layout = defaultHomeWidgets();
  assert.deepEqual(moveHomeWidget(layout, "budgets", -1), layout);
  assert.deepEqual(moveHomeWidget(layout, "services", 1), layout);
  assert.deepEqual(
    moveHomeWidget(layout, "budgets", 1)
      .slice(0, 2)
      .map(({ id }) => id),
    ["vaults", "budgets"],
  );
  assert.equal(layout[0]?.id, "budgets");
});

void test("the home keeps its financial controls outside the configurable layout", () => {
  const home = readFileSync(new URL("../src/screens/HomeScreen.tsx", import.meta.url), "utf8");
  const editor = readFileSync(
    new URL("../src/components/HomeWidgetEditor.tsx", import.meta.url),
    "utf8",
  );
  const storage = readFileSync(
    new URL("../src/services/home-widget-preferences.ts", import.meta.url),
    "utf8",
  );
  assert.match(home, /onOpenActivity\(entry.id\)/);
  assert.match(home, /widgets\s*\.filter\(\(\{ visible \}\) => visible\)/);
  assert.match(editor, /await onApply\(draft\)/);
  assert.match(storage, /apiBaseUrl\.replace[\s\S]+payerWalletId, "home"/);
  assert.doesNotMatch(storage, /fetch\(|balance|accessToken/);
});
