import { useState } from "react";
import { useCashflowReducedMotion } from "./preferences";
import {
  ActionIcon,
  Button,
  Paper,
  Popover,
  Tooltip,
  Text,
  Stack,
} from "@mantine/core";
export function UiButton({
  children,
  variant = "default",
  className = "",
  ...props
}) {
  return (
    <Button
      variant={variant}
      className={
        "cf-action " + (variant === "filled" ? "cf-primary " : "") + className
      }
      {...props}
    >
      {children}
    </Button>
  );
}
export function IconButton({ label, children, ...props }) {
  return (
    <Tooltip label={label} openDelay={300}>
      <ActionIcon
        aria-label={label}
        variant="default"
        className="cf-action"
        {...props}
      >
        {children}
      </ActionIcon>
    </Tooltip>
  );
}
export function Surface({ children, className = "", ...props }) {
  return (
    <Paper className={"cf-surface " + className} {...props}>
      {children}
    </Paper>
  );
}
export function ContextEditor({ label = "Modifica", children }) {
  const [opened, setOpened] = useState(false);
  const reduced = useCashflowReducedMotion();
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      middlewares={{ flip: true, shift: true }}
      trapFocus
      returnFocus
      withinPortal
      withArrow
      transitionProps={{ duration: reduced ? 0 : 180, transition: "pop" }}
    >
      <Popover.Target>
        <UiButton onClick={() => setOpened((v) => !v)} aria-expanded={opened}>
          {label}
        </UiButton>
      </Popover.Target>
      <Popover.Dropdown className="cf-overlay">
        <Stack gap="xs">
          {children}
          <UiButton onClick={() => setOpened(false)}>Chiudi</UiButton>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
export function EmptyState({ title, description, action }) {
  return (
    <Stack align="center" gap="xs" className="cf-empty">
      <Text fw={600}>{title}</Text>
      <Text size="sm" c="dimmed" ta="center">
        {description}
      </Text>
      {action}
    </Stack>
  );
}
