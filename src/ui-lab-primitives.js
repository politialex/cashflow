import { createElement as h } from 'react';
import { Paper, Stack, Text } from '@mantine/core';

// The UI Lab's Surface and EmptyState primitives, styled by Cashflow tokens.
export function Surface({ className, children }) {
  return h(Paper, { className, unstyled: true }, children);
}

export function EmptyState({ title, description }) {
  return h(Stack, { className: 'cf-shell-empty', unstyled: true },
    h(Text, { component: 'strong', className: 'cf-shell-title', unstyled: true }, title),
    h(Text, { component: 'p', className: 'cf-shell-description', unstyled: true }, description));
}
