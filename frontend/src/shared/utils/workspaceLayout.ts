// Short/narrow viewports use document scrolling so filters cannot consume the workspace.
export const workspaceQuery = '(min-width: 1200px) and (min-height: 800px)';
export const workspaceMedia = `@media ${workspaceQuery}`;
