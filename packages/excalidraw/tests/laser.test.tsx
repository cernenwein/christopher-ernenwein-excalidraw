import { vi } from "vitest";

import { CURSOR_TYPE } from "@excalidraw/common";
import { getElementAbsoluteCoords } from "@excalidraw/element";

import { Excalidraw } from "../index";
import {
  cleanAppStateForExport,
  clearAppStateForDatabase,
  clearAppStateForLocalStorage,
  getDefaultAppState,
} from "../appState";
import { getLinkHandleFromCoords } from "../components/hyperlink/helpers";
import { restoreAppState } from "../data/restore";
import { getNormalizedZoom } from "../scene";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { act, fireEvent, GlobalTestState, render, waitFor } from "./test-utils";

import type { Collaborator, ExcalidrawProps, SocketId } from "../types";

describe("laser tool interactions", () => {
  const h = window.h;
  const mouse = new Pointer("mouse");

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stores only the laser mode preference in browser app state", () => {
    expect(getDefaultAppState().laserPointerMode).toBe("temporary");
    expect(
      clearAppStateForLocalStorage({ laserPointerMode: "persistent" }),
    ).toEqual({ laserPointerMode: "persistent" });
    expect(cleanAppStateForExport({ laserPointerMode: "persistent" })).toEqual(
      {},
    );
    expect(
      clearAppStateForDatabase({ laserPointerMode: "persistent" }),
    ).toEqual({});
    expect(
      restoreAppState({}, { laserPointerMode: "persistent" }).laserPointerMode,
    ).toBe("persistent");
    expect(
      restoreAppState({}, { laserPointerMode: "invalid" as any })
        .laserPointerMode,
    ).toBe("temporary");
  });

  it("keeps persistent strokes until one clear action removes them", async () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    await render(<Excalidraw />);

    act(() => {
      h.app.setActiveTool({ type: "laser" });
      h.app.setState({ laserPointerMode: "persistent" });
    });

    mouse.reset();
    mouse.downAt(20, 20);
    mouse.moveTo(40, 40);
    mouse.moveTo(60, 30);
    mouse.upAt(60, 30);

    const trail = h.app.laserTrails.persistentTrail;
    const firstPath =
      document.querySelector<SVGPathElement>(".SVGLayer svg path")!;
    const firstPathData = firstPath.getAttribute("d")!;
    expect(firstPathData).not.toBe("");
    expect(trail.hasTrails).toBe(true);
    expect(trail.isAnimating).toBe(false);

    mouse.downAt(100, 100);
    mouse.moveTo(120, 130);
    mouse.upAt(120, 130);
    expect(firstPath.getAttribute("d")).toContain(firstPathData);
    const beforeViewportUpdate = firstPath.getAttribute("d");

    now = 5000;
    act(() => {
      h.app.setState({ scrollX: h.state.scrollX + 50 });
    });
    await waitFor(() =>
      expect(firstPath.getAttribute("d")).not.toBe(beforeViewportUpdate),
    );
    expect(trail.hasTrails).toBe(true);
    expect(trail.isAnimating).toBe(false);

    const beforeZoomUpdate = firstPath.getAttribute("d");
    const { scrollX, scrollY } = h.state;
    act(() => {
      h.app.setState({ zoom: { value: getNormalizedZoom(2) } });
    });
    expect([h.state.scrollX, h.state.scrollY]).toEqual([scrollX, scrollY]);
    await waitFor(() =>
      expect(firstPath.getAttribute("d")).not.toBe(beforeZoomUpdate),
    );
    expect(trail.isAnimating).toBe(false);

    fireEvent.click(
      GlobalTestState.renderResult.getByTestId("laser-clear-annotations"),
    );
    expect(trail.hasTrails).toBe(false);
    expect(document.querySelector(".SVGLayer svg path")).toBe(null);
  });

  it("clears an in-progress persistent stroke safely", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setActiveTool({ type: "laser" });
      h.app.setState({ laserPointerMode: "persistent" });
    });

    mouse.reset();
    mouse.downAt(20, 20);
    expect(h.app.laserTrails.persistentTrail.hasCurrentTrail).toBe(true);

    fireEvent.click(
      GlobalTestState.renderResult.getByTestId("laser-clear-annotations"),
    );
    expect(h.app.laserTrails.persistentTrail.hasTrails).toBe(false);

    mouse.upAt(20, 20);
    expect(h.app.laserTrails.persistentTrail.hasTrails).toBe(false);
  });

  it("keeps temporary laser decay as the default", async () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    await render(<Excalidraw />);

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });
    expect(h.state.laserPointerMode).toBe("temporary");

    mouse.reset();
    mouse.downAt(20, 20);
    mouse.moveTo(50, 50);
    mouse.upAt(50, 50);
    expect(h.app.laserTrails.localTrail.hasTrails).toBe(true);
    expect(h.app.laserTrails.persistentTrail.hasTrails).toBe(false);

    now = 2000;
    await waitFor(() =>
      expect(h.app.laserTrails.localTrail.hasTrails).toBe(false),
    );
  });

  it("shows the mode control on desktop", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    const persistentButton = GlobalTestState.renderResult.getByTestId(
      "laser-mode-persistent",
    );
    fireEvent.click(persistentButton);
    expect(h.state.laserPointerMode).toBe("persistent");
    expect(persistentButton).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps desktop laser control hit targets from overlapping", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    const temporary = GlobalTestState.renderResult.getByTestId(
      "laser-mode-temporary",
    );
    const persistent = GlobalTestState.renderResult.getByTestId(
      "laser-mode-persistent",
    );
    const clear = GlobalTestState.renderResult.getByTestId(
      "laser-clear-annotations",
    );

    for (const button of [temporary, persistent, clear]) {
      expect(button).toHaveStyle({
        width: "auto",
        minWidth: "max-content",
        overflow: "hidden",
        whiteSpace: "nowrap",
      });
    }

    expect(temporary.textContent).toBe("Temporary");
    expect(persistent.textContent).toBe("Persistent");
    expect(clear.textContent).toBe("Clear annotations");
    expect(clear.compareDocumentPosition(persistent)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
    expect(persistent.compareDocumentPosition(temporary)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
  });

  it("keeps the mode controls usable in a narrow phone toolbar", async () => {
    await render(<Excalidraw UIOptions={{ getFormFactor: () => "phone" }} />);
    fireEvent.resize(window);
    await waitFor(() => expect(h.app.editorInterface.formFactor).toBe("phone"));

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    const controls = GlobalTestState.renderResult.container.querySelector(
      ".laser-pointer-options--mobile .Stack_horizontal",
    );
    expect(controls).toHaveStyle({
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gridAutoFlow: "row",
      width: "100%",
    });
    expect(
      GlobalTestState.renderResult.getByTestId("laser-clear-annotations"),
    ).toHaveStyle({ gridColumn: "1 / -1", width: "100%" });
  });

  it("opens links while using the laser tool", async () => {
    const onLinkOpenSpy = vi.fn();
    const onLinkOpen: NonNullable<ExcalidrawProps["onLinkOpen"]> = (
      ...args
    ) => {
      onLinkOpenSpy(...args);
      args[1].preventDefault();
    };
    await render(<Excalidraw onLinkOpen={onLinkOpen} />);

    const linkedRect = API.createElement({
      type: "rectangle",
      x: 20,
      y: 20,
      width: 120,
      height: 90,
    });
    API.setElements([linkedRect]);
    API.updateElement(linkedRect, {
      link: "https://example.com",
    });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    const currentRect = API.getElement(linkedRect);
    const [x1, y1, x2, y2] = getElementAbsoluteCoords(currentRect, elementsMap);
    const [linkX, linkY, linkWidth, linkHeight] = getLinkHandleFromCoords(
      [x1, y1, x2, y2],
      currentRect.angle,
      h.state,
    );
    const iconCenterX = linkX + linkWidth / 2;
    const iconCenterY = linkY + linkHeight / 2;

    mouse.moveTo(iconCenterX, iconCenterY);
    expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
      CURSOR_TYPE.POINTER,
    );

    mouse.clickAt(iconCenterX, iconCenterY);
    expect(onLinkOpenSpy).toHaveBeenCalledTimes(1);
  });

  it("activates embeddables on center click while using the laser tool", async () => {
    await render(<Excalidraw />);

    const embeddable = API.createElement({
      type: "embeddable",
      x: 40,
      y: 40,
      width: 300,
      height: 180,
    });
    API.setElements([embeddable]);
    API.updateElement(embeddable, {
      link: "https://www.youtube.com/watch?v=gkGMXY0wekg",
    });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    const handleIframeLikeCenterClickSpy = vi.spyOn(
      h.app as unknown as {
        handleIframeLikeCenterClick: () => void;
      },
      "handleIframeLikeCenterClick",
    );

    const centerX = embeddable.x + embeddable.width / 2;
    const centerY = embeddable.y + embeddable.height / 2;

    mouse.moveTo(centerX, centerY);
    expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
      CURSOR_TYPE.POINTER,
    );
    mouse.clickAt(centerX, centerY);

    expect(handleIframeLikeCenterClickSpy).toHaveBeenCalled();

    await waitFor(() => {
      expect(h.state.activeEmbeddable?.element.id).toBe(embeddable.id);
      expect(h.state.activeEmbeddable?.state).toBe("active");
    });

    handleIframeLikeCenterClickSpy.mockRestore();
  });

  it("activates embeddables covered by a higher z-index canvas element", async () => {
    await render(<Excalidraw />);

    const embeddable = API.createElement({
      type: "embeddable",
      x: 40,
      y: 40,
      width: 300,
      height: 180,
    });
    const coveringRectangle = API.createElement({
      type: "rectangle",
      x: 40,
      y: 40,
      width: 300,
      height: 180,
      backgroundColor: "#ff0000",
      fillStyle: "solid",
    });
    API.setElements([embeddable, coveringRectangle]);
    API.updateElement(embeddable, {
      link: "https://www.youtube.com/watch?v=gkGMXY0wekg",
    });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    const centerX = embeddable.x + embeddable.width / 2;
    const centerY = embeddable.y + embeddable.height / 2;

    mouse.moveTo(centerX, centerY);
    expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
      CURSOR_TYPE.POINTER,
    );
    mouse.clickAt(centerX, centerY);

    await waitFor(() => {
      expect(h.state.activeEmbeddable?.element.id).toBe(embeddable.id);
      expect(h.state.activeEmbeddable?.state).toBe("active");
    });
  });

  it("doesn't pan in view mode when laser tool is active", async () => {
    await render(<Excalidraw />);

    API.setAppState({ viewModeEnabled: true });
    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    expect(GlobalTestState.interactiveCanvas.style.cursor).toContain("");

    const initialScrollX = h.state.scrollX;
    const initialScrollY = h.state.scrollY;

    mouse.downAt(100, 100);
    mouse.moveTo(180, 160);
    mouse.upAt(180, 160);

    expect(h.state.scrollX).toBe(initialScrollX);
    expect(h.state.scrollY).toBe(initialScrollY);
    expect(GlobalTestState.interactiveCanvas.style.cursor).toContain("");
  });

  it("cleans up remote laser trails when the last collaborator leaves", async () => {
    await render(<Excalidraw />);

    const socketId = "socket-id" as SocketId;
    const collaborators = new Map<SocketId, Collaborator>([
      [
        socketId,
        {
          pointer: {
            x: 10,
            y: 10,
            tool: "laser",
          },
          button: "down",
        },
      ],
    ]);
    const svgLayer = document.querySelector(".SVGLayer svg")!;

    act(() => {
      h.app.updateScene({ collaborators });
    });

    expect(svgLayer.querySelectorAll("path")).toHaveLength(1);

    act(() => {
      h.app.updateScene({ collaborators: new Map() });
    });

    expect(svgLayer.querySelectorAll("path")).toHaveLength(0);
  });
});

describe("iframe-like element hit testing outside frame bounds", () => {
  const h = window.h;
  const mouse = new Pointer("mouse");
  const iframeLikeTypes = ["embeddable", "iframe"] as const;

  const addFramedIframeLikeElement = (type: typeof iframeLikeTypes[number]) => {
    const frame = API.createElement({
      type: "frame",
      x: 40,
      y: 40,
      width: 100,
      height: 180,
    });
    const iframeLikeElement = API.createElement({
      type,
      x: 80,
      y: 40,
      width: 300,
      height: 180,
      frameId: frame.id,
    });
    API.setElements([frame, iframeLikeElement]);
    if (type === "embeddable") {
      API.updateElement(iframeLikeElement, {
        link: "https://www.youtube.com/watch?v=gkGMXY0wekg",
      });
    }

    return { frame, iframeLikeElement };
  };

  it.each(iframeLikeTypes)(
    "activates the visible part of a %s outside its frame",
    async (type) => {
      await render(<Excalidraw />);
      const { frame, iframeLikeElement } = addFramedIframeLikeElement(type);

      act(() => {
        h.app.setActiveTool({ type: "laser" });
      });

      const centerX = iframeLikeElement.x + iframeLikeElement.width / 2;
      const centerY = iframeLikeElement.y + iframeLikeElement.height / 2;
      expect(centerX).toBeGreaterThan(frame.x + frame.width);

      mouse.moveTo(centerX, centerY);
      expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
        CURSOR_TYPE.POINTER,
      );
      mouse.clickAt(centerX, centerY);

      await waitFor(() => {
        expect(h.state.activeEmbeddable?.element.id).toBe(iframeLikeElement.id);
        expect(h.state.activeEmbeddable?.state).toBe("active");
      });
    },
  );

  it.each(iframeLikeTypes)(
    "drags a %s from its visible part outside its frame",
    async (type) => {
      await render(<Excalidraw />);
      const { frame, iframeLikeElement } = addFramedIframeLikeElement(type);
      const startX = frame.x + frame.width + 20;
      const startY = iframeLikeElement.y + iframeLikeElement.height / 2;
      const initialX = iframeLikeElement.x;
      const initialY = iframeLikeElement.y;

      mouse.moveTo(startX, startY);
      mouse.downAt(startX, startY);
      mouse.moveTo(startX + 30, startY + 20);
      mouse.upAt(startX + 30, startY + 20);

      const draggedElement = API.getElement(iframeLikeElement);
      expect(draggedElement.x).toBe(initialX + 30);
      expect(draggedElement.y).toBe(initialY + 20);
    },
  );
});
