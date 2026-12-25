/// <reference types="vite/client" />

declare module "*" with { type: "iife" } {
  const content: string;
  export default content;
}
