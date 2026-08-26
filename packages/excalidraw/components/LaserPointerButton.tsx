import clsx from "clsx";

import { t } from "../i18n";

import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { Island } from "./Island";
import Stack from "./Stack";
import { laserPointerToolIcon } from "./icons";

import type { AppClassProperties } from "../types";

type LaserPointerButtonProps = {
  title?: string;
  checked: boolean;
  onChange?(): void;
  isMobile?: boolean;
};

export const LaserPointerButton = (props: LaserPointerButtonProps) => {
  return (
    <IconButton
      className={clsx("ToolIcon__LaserPointer", {
        "is-mobile": props.isMobile,
      })}
      type="toggle"
      size="small"
      icon={laserPointerToolIcon}
      checked={props.checked}
      title={`${props.title}`}
      aria-label={`${props.title}`}
      data-testid="toolbar-LaserPointer"
      onSelect={() => props.onChange?.()}
    />
  );
};

export const LaserPointerOptions = ({
  app,
  isMobile = false,
}: {
  app: AppClassProperties;
  isMobile?: boolean;
}) => {
  const persistent = app.state.laserPointerMode === "persistent";

  return (
    <Island
      padding={1}
      className={clsx("laser-pointer-options", {
        "laser-pointer-options--mobile": isMobile,
      })}
    >
      <Stack.Row
        gap={0.5}
        align="center"
        style={
          isMobile
            ? {
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gridAutoFlow: "row",
                gridAutoColumns: "auto",
                width: "100%",
              }
            : undefined
        }
      >
        <span style={isMobile ? { gridColumn: "1 / -1" } : undefined}>
          {t("laserPointer.mode")}
        </span>
        <Button
          data-testid="laser-mode-temporary"
          selected={!persistent}
          aria-pressed={!persistent}
          style={isMobile ? { width: "100%" } : undefined}
          onSelect={() => app.setAppState({ laserPointerMode: "temporary" })}
        >
          {t("laserPointer.temporary")}
        </Button>
        <Button
          data-testid="laser-mode-persistent"
          selected={persistent}
          aria-pressed={persistent}
          style={isMobile ? { width: "100%" } : undefined}
          onSelect={() => app.setAppState({ laserPointerMode: "persistent" })}
        >
          {t("laserPointer.persistent")}
        </Button>
        <Button
          data-testid="laser-clear-annotations"
          style={isMobile ? { gridColumn: "1 / -1", width: "100%" } : undefined}
          onSelect={() => app.laserTrails.clearPersistentTrails()}
        >
          {t("laserPointer.clearAnnotations")}
        </Button>
      </Stack.Row>
    </Island>
  );
};
