/// <reference types="vite/client" />

declare module 'virtual:menu' {
  const menu: import('../shared/menuFile').MenuFile;
  export default menu;
}
