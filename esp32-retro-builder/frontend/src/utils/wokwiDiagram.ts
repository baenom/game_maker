import { BuilderConfig } from '../types/builder';
import { getActiveButtonKeys } from './gpioRules';

function esp32WokwiPin(gpio: number): string {
  if (gpio === 36) return 'esp:VP';
  if (gpio === 39) return 'esp:VN';
  if (gpio === 1) return 'esp:TX0';
  if (gpio === 3) return 'esp:RX0';
  return `esp:${gpio}`;
}

/**
 * Generates a ready-to-paste Wokwi diagram.json matching the user's exact
 * ILI9341 LCD + MicroSD + Buttons/Joystick GPIO configuration.
 */
export function generateWokwiDiagramJson(config: BuilderConfig): string {
  const parts: Array<Record<string, unknown>> = [
    {
      type: 'board-esp32-devkit-c-v4',
      id: 'esp',
      top: 0,
      left: 0,
      attrs: {},
    },
  ];

  const connections: Array<[string, string, string, string[]]> = [];

  if (config.display.type === 'ILI9341') {
    const p = config.display.pins;
    parts.push({
      type: 'wokwi-ili9341',
      id: 'lcd1',
      top: -120,
      left: -340,
      attrs: {},
    });

    connections.push(
      ['lcd1:VCC', 'esp:3V3', 'red', []],
      ['lcd1:GND', 'esp:GND.1', 'black', []],
      ['lcd1:CS', esp32WokwiPin(p.cs), 'orange', []],
      ['lcd1:RST', esp32WokwiPin(p.rst), 'purple', []],
      ['lcd1:D/C', esp32WokwiPin(p.dc), 'yellow', []],
      ['lcd1:MOSI', esp32WokwiPin(p.mosi), 'cyan', []],
      ['lcd1:SCK', esp32WokwiPin(p.sclk), 'blue', []],
      ['lcd1:LED', esp32WokwiPin(p.bl), 'green', []]
    );
  }

  if (config.sd_card.enabled) {
    const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
    const sdMosi = shareSpi ? config.display.pins.mosi : config.sd_card.mosi;
    const sdSclk = shareSpi ? config.display.pins.sclk : config.sd_card.sclk;

    parts.push({
      type: 'wokwi-microsd-card',
      id: 'sd1',
      top: 230,
      left: -260,
      attrs: {},
    });

    connections.push(
      ['sd1:VCC', 'esp:3V3', 'red', []],
      ['sd1:GND', 'esp:GND.1', 'black', []],
      ['sd1:CS', esp32WokwiPin(config.sd_card.cs), 'gold', []],
      ['sd1:DI', esp32WokwiPin(sdMosi), 'cyan', []],
      ['sd1:DO', esp32WokwiPin(config.sd_card.miso), 'green', []],
      ['sd1:SCK', esp32WokwiPin(sdSclk), 'blue', []]
    );
  }

  if (config.joystick.enabled) {
    parts.push({
      type: 'wokwi-analog-joystick',
      id: 'joy1',
      top: -60,
      left: 240,
      attrs: {},
    });
    connections.push(
      ['joy1:VCC', 'esp:3V3', 'red', []],
      ['joy1:GND', 'esp:GND.2', 'black', []],
      ['joy1:HORZ', esp32WokwiPin(config.joystick.vrx), 'blue', []],
      ['joy1:VERT', esp32WokwiPin(config.joystick.vry), 'green', []]
    );
    if (config.joystick.sw !== null) {
      connections.push(['joy1:SEL', esp32WokwiPin(config.joystick.sw), 'violet', []]);
    }
  }

  const activeButtons = getActiveButtonKeys(config);
  activeButtons.forEach((key, idx) => {
    const btn = config.buttons[key];
    const id = `btn_${key.toLowerCase()}`;
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    parts.push({
      type: 'wokwi-pushbutton',
      id,
      top: (config.joystick.enabled ? 130 : -40) + row * 80,
      left: 220 + col * 85,
      attrs: { color: key === 'A' ? 'red' : key === 'B' ? 'blue' : 'grey', label: key },
    });
    connections.push(
      [`${id}:1.l`, esp32WokwiPin(btn.gpio), '#6e9bc5', []],
      [`${id}:2.l`, 'esp:GND.2', 'black', []]
    );
  });

  return JSON.stringify(
    {
      version: 1,
      author: 'ESP32 Retro-Go No-Code Builder',
      editor: 'wokwi',
      parts,
      connections,
      dependencies: {},
    },
    null,
    2
  );
}
