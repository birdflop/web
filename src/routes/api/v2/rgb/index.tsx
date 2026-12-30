import type { RequestHandler } from '@qwik.dev/router';
import { parseColorStops, parseRgbQuery } from '~/util/rgb/api';
import {
  colorFormats,
  rgbDefaults,
  generateOutput,
  FORMAT_KEYS,
  type ColorFormat,
  type Formatting,
} from '@birdflop/rgbirdflop';

export const onGet: RequestHandler = ({ json, query }) => {
  let output;
  try {
    output = getOutput(parseRgbQuery(query));
  } catch (e: unknown) {
    throw json(400, { error: e instanceof Error ? e.message : String(e) });
  }
  throw json(200, output);
};

export const onPost: RequestHandler = async ({ json, parseBody }) => {
  let output;
  try {
    const body = (await parseBody()) as Record<string, unknown>;
    output = getOutput(body);
  } catch (e: unknown) {
    throw json(400, { error: e instanceof Error ? e.message : String(e) });
  }

  throw json(200, output);
};

const descriptions: {
  [key in keyof typeof rgbDefaults]?: string;
} = {
  text: 'The text to use for the gradient.',
  colors: 'The colors to use for the gradient. Must be in hex format.',
  shadowColors:
    'The colors to use for the text shadow gradient. Must be in hex format and requires color format set to JSON or MiniMessage',
  colorFormat:
    'The format to use for the color and format codes. For MiniMessage or JSON, { color: "MiniMessage" } can be used.',
  prefixSuffix:
    'The prefix or suffix to use for the text. Usually used for commands and stuff. $t will be replaced with the output text, if $t is not included, the output will not show.',
  trimSpaces:
    "Whether or not to trim color codes from spaces. Turn this off if you're using empty underlines or strikethroughs.",
  colorLength: 'The amount of characters for one color step.',
  baseFormatting: 'The base formatting options to apply (bold, italic, etc.).',
};

const customTypes: {
  [key in keyof typeof rgbDefaults]?: string;
} = {
  colors: 'Color[] - see types in docs | string[]',
  shadowColors: 'Color[] - see types in docs | string[]',
  colorFormat:
    'RegularFormatting | MiniMessageFormatting | JSONFormatting - see types in docs',
  baseFormatting: 'Formatting - see types in docs',
};

export const rgbOptions = (
  Object.keys(rgbDefaults) as (keyof typeof rgbDefaults)[]
)
  .filter((key) => !['version', 'disperse', 'customFormat'].includes(key))
  .reduce(
    (
      acc: {
        [key in keyof typeof rgbDefaults]?: {
          type: string;
          description: string;
          default: unknown;
        };
      },
      key
    ) => {
      const description = descriptions[key];
      const customType = customTypes[key];
      acc[key] = {
        type: customType ?? typeof rgbDefaults[key],
        description: description ?? `${key} has not been documented yet.`,
        default: rgbDefaults[key],
      };
      return acc;
    },
    {}
  );

function getOutput(bodyInput: Record<string, unknown> | null | undefined) {
  const body = bodyInput ? { ...bodyInput } : {};

  // Map flat formatting flags to baseFormatting object
  const baseFormatting: Formatting = {};
  for (const key of FORMAT_KEYS) {
    if (typeof body[key] === 'boolean') baseFormatting[key] = body[key];
  }
  if (Object.keys(baseFormatting).length > 0) {
    const existingBase = (body.baseFormatting ?? {}) as Record<string, boolean>;
    body.baseFormatting = {
      ...rgbDefaults.baseFormatting,
      ...existingBase,
      ...baseFormatting,
    };
  }

  const options = body.silent
    ? {}
    : {
        input: {
          ...rgbDefaults,
          ...body,
        },
        options: {
          ...rgbOptions,
          silent: {
            type: 'boolean',
            description: 'Set this to true to hide the options and input.',
            default: false,
          },
        },
      };

  const format = (body.colorFormat ?? body.colorformat ?? body.format) as
    | ColorFormat
    | undefined;
  if (format) {
    const matched = colorFormats.find((f) => f.color === format.color);
    body.colorFormat = { ...(matched ?? { char: '&' }), ...format };
  }

  if (body.colors !== undefined)
    body.colors = parseColorStops(body.colors, 'colors');
  const shadowColors = body.shadowColors ?? body.shadowcolors;
  if (shadowColors != null)
    body.shadowColors = parseColorStops(shadowColors, 'shadowColors');

  const output = generateOutput({
    ...rgbDefaults,
    ...(body as Partial<typeof rgbDefaults>),
  });
  return {
    output,
    ...options,
  };
}
