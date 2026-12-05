// DEV ONLY: alternative entry that boots the app shell with the fake Game / Fx / Renderer and
// never imports the real modules (usable while they are missing or broken).
import { startApp } from '../ui/shell';
import { FakeGame } from './fake-game';
import { FakeFx, FakeRenderer } from './fake-render';

startApp({ Game: FakeGame, Fx: FakeFx, Renderer: FakeRenderer });
