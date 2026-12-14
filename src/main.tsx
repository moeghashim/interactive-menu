import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import menu from 'virtual:menu';
import './index.css';
import { BurgersTheme } from './themes/BurgersTheme';
import { CafeTheme } from './themes/CafeTheme';
import { CantinaTheme } from './themes/CantinaTheme';

const themes = { burgers: BurgersTheme, cafe: CafeTheme, cantina: CantinaTheme };
const Theme = themes[menu.theme];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme menu={menu} />
  </StrictMode>,
);
