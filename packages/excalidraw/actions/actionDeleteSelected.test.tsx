import React from "react";

import { Excalidraw } from "../index";
import { API } from "../tests/helpers/api";
import {
  act,
  assertElements,
  fireEvent,
  render,
  screen,
} from "../tests/test-utils";

import { actionDeleteSelected as deleteSelectedAction } from "./actionDeleteSelected";

const { h } = window;

const actionDeleteSelected = {
  ...deleteSelectedAction,
  perform: (...args: Parameters<typeof deleteSelectedAction.perform>) =>
    deleteSelectedAction.perform(
      args[0],
      args[1],
      { confirmed: true },
      args[3],
    ),
};

describe("confirming larger deletions", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });

  it("deletes one simple element immediately", () => {
    const rectangle = API.createElement({ type: "rectangle" });
    API.setElements([rectangle]);
    API.setSelectedElements([rectangle]);

    act(() => {
      h.app.actionManager.executeAction(deleteSelectedAction);
    });

    expect(h.elements[0].isDeleted).toBe(true);
    expect(screen.queryByText("Delete selected elements?")).toBeNull();
  });

  it("cancels or confirms deleting multiple elements", () => {
    const rectangles = [
      API.createElement({ type: "rectangle" }),
      API.createElement({ type: "rectangle" }),
    ];
    API.setElements(rectangles);
    API.setSelectedElements(rectangles);

    act(() => {
      h.app.actionManager.executeAction(deleteSelectedAction);
    });
    expect(h.elements.every((element) => !element.isDeleted)).toBe(true);

    fireEvent.click(screen.getByText("Cancel"));
    expect(h.elements.every((element) => !element.isDeleted)).toBe(true);
    expect(Object.keys(h.state.selectedElementIds)).toHaveLength(2);

    act(() => {
      h.app.actionManager.executeAction(deleteSelectedAction);
    });
    fireEvent.click(screen.getByText("Confirm"));
    expect(h.elements.every((element) => element.isDeleted)).toBe(true);
  });

  it("deletes only the selection that opened the confirmation dialog", () => {
    const rectangles = [
      API.createElement({ type: "rectangle" }),
      API.createElement({ type: "rectangle" }),
      API.createElement({ type: "rectangle" }),
    ];
    API.setElements(rectangles);
    API.setSelectedElements(rectangles.slice(0, 2));

    act(() => {
      h.app.actionManager.executeAction(deleteSelectedAction);
    });

    API.setSelectedElements([rectangles[2]]);
    fireEvent.click(screen.getByText("Confirm"));

    expect(h.elements[0].isDeleted).toBe(true);
    expect(h.elements[1].isDeleted).toBe(true);
    expect(h.elements[2].isDeleted).toBe(false);
  });

  it("confirms deleting a frame", () => {
    const frame = API.createElement({ type: "frame" });
    API.setElements([frame]);
    API.setSelectedElements([frame]);

    act(() => {
      h.app.actionManager.executeAction(deleteSelectedAction);
    });
    expect(h.elements[0].isDeleted).toBe(false);

    fireEvent.click(screen.getByText("Confirm"));
    expect(h.elements[0].isDeleted).toBe(true);
  });
});

describe("deleting selected elements when frame selected should keep children + select them", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });

  it("frame only", async () => {
    const f1 = API.createElement({
      type: "frame",
    });

    const r1 = API.createElement({
      type: "rectangle",
      frameId: f1.id,
    });

    API.setElements([f1, r1]);

    API.setSelectedElements([f1]);

    act(() => {
      h.app.actionManager.executeAction(actionDeleteSelected);
    });

    assertElements(h.elements, [
      { id: f1.id, isDeleted: true },
      { id: r1.id, isDeleted: false, selected: true },
    ]);
  });

  it("frame + text container (text's frameId set)", async () => {
    const f1 = API.createElement({
      type: "frame",
    });

    const r1 = API.createElement({
      type: "rectangle",
      frameId: f1.id,
    });

    const t1 = API.createElement({
      type: "text",
      width: 200,
      height: 100,
      fontSize: 20,
      containerId: r1.id,
      frameId: f1.id,
    });

    h.app.scene.mutateElement(r1, {
      boundElements: [{ type: "text", id: t1.id }],
    });

    API.setElements([f1, r1, t1]);

    API.setSelectedElements([f1]);

    act(() => {
      h.app.actionManager.executeAction(actionDeleteSelected);
    });

    assertElements(h.elements, [
      { id: f1.id, isDeleted: true },
      { id: r1.id, isDeleted: false, selected: true },
      { id: t1.id, isDeleted: false },
    ]);
  });

  it("frame + text container (text's frameId not set)", async () => {
    const f1 = API.createElement({
      type: "frame",
    });

    const r1 = API.createElement({
      type: "rectangle",
      frameId: f1.id,
    });

    const t1 = API.createElement({
      type: "text",
      width: 200,
      height: 100,
      fontSize: 20,
      containerId: r1.id,
      frameId: null,
    });

    h.app.scene.mutateElement(r1, {
      boundElements: [{ type: "text", id: t1.id }],
    });

    API.setElements([f1, r1, t1]);

    API.setSelectedElements([f1]);

    act(() => {
      h.app.actionManager.executeAction(actionDeleteSelected);
    });

    assertElements(h.elements, [
      { id: f1.id, isDeleted: true },
      { id: r1.id, isDeleted: false, selected: true },
      { id: t1.id, isDeleted: false },
    ]);
  });

  it("frame + text container (text selected too)", async () => {
    const f1 = API.createElement({
      type: "frame",
    });

    const r1 = API.createElement({
      type: "rectangle",
      frameId: f1.id,
    });

    const t1 = API.createElement({
      type: "text",
      width: 200,
      height: 100,
      fontSize: 20,
      containerId: r1.id,
      frameId: null,
    });

    h.app.scene.mutateElement(r1, {
      boundElements: [{ type: "text", id: t1.id }],
    });

    API.setElements([f1, r1, t1]);

    API.setSelectedElements([f1, t1]);

    act(() => {
      h.app.actionManager.executeAction(actionDeleteSelected);
    });

    assertElements(h.elements, [
      { id: f1.id, isDeleted: true },
      { id: r1.id, isDeleted: false, selected: true },
      { id: t1.id, isDeleted: false },
    ]);
  });

  it("frame + labeled arrow", async () => {
    const f1 = API.createElement({
      type: "frame",
    });

    const a1 = API.createElement({
      type: "arrow",
      frameId: f1.id,
    });

    const t1 = API.createElement({
      type: "text",
      width: 200,
      height: 100,
      fontSize: 20,
      containerId: a1.id,
      frameId: null,
    });

    h.app.scene.mutateElement(a1, {
      boundElements: [{ type: "text", id: t1.id }],
    });

    API.setElements([f1, a1, t1]);

    API.setSelectedElements([f1, t1]);

    act(() => {
      h.app.actionManager.executeAction(actionDeleteSelected);
    });

    assertElements(h.elements, [
      { id: f1.id, isDeleted: true },
      { id: a1.id, isDeleted: false, selected: true },
      { id: t1.id, isDeleted: false },
    ]);
  });

  it("frame + children selected", async () => {
    const f1 = API.createElement({
      type: "frame",
    });
    const r1 = API.createElement({
      type: "rectangle",
      frameId: f1.id,
    });
    API.setElements([f1, r1]);

    API.setSelectedElements([f1, r1]);

    act(() => {
      h.app.actionManager.executeAction(actionDeleteSelected);
    });

    assertElements(h.elements, [
      { id: f1.id, isDeleted: true },
      { id: r1.id, isDeleted: false, selected: true },
    ]);
  });
});
