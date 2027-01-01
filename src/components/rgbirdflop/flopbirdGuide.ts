import type { FlopbirdStep } from '~/util/flopbird';

/**
 * Shared by RGBirdflop, its advanced mode and Animated TAB. Steps about
 * something the page doesn't have are skipped.
 */
export const rgbGuide: FlopbirdStep[] = [
  {
    description: "Hi! I'm here to help you create RGB gradients!",
  },
  {
    id: 'input',
    description: "First, type something into the text box I'm on top of!",
  },
  {
    id: 'colorlistcolorstext',
    description:
      'Next, pick some colors from the color list to create your gradient!',
    openItem: 'colors',
  },
  {
    id: 'output',
    description: 'Then copy the output and use it in Minecraft!',
    openItem: 'output',
  },
  {
    id: 'format-dropdown',
    description:
      "You can change the format of the hex codes if the server you're playing on requires a different format.",
    openItem: 'output',
  },
  {
    id: 'length',
    description:
      'This setting changes how long the gradient scroll effect is, a higher value gives you a smoother, longer animation',
    openItem: 'colors',
  },
  {
    id: 'type-dropdown',
    description:
      'This is the animation type, which changes the style of your gradient animation.',
  },
  {
    id: 'colormaptext',
    description:
      'The color map shows you how the colors are distributed across your text. You can use this to fine-tune your gradient!',
  },
  {
    id: 'gradientType-dropdown',
    description:
      "There are multiple gradient types to choose from, this is useful if the gradient doesn't look vibrant enough :)",
    openItem: 'colors',
  },
  {
    id: 'prefixsuffix',
    description:
      'If you are using a command such as /nick, you can add a prefix/suffix to your text here to make it easier to copy and paste! Make sure to include $t where you want your text to go.',
    openItem: 'options',
  },
  {
    id: 'formatting-container',
    description:
      'You can also add formatting to your text over here, try it out!',
  },
  {
    id: 'findmorepresets',
    description:
      'Finally, before I go, you can also check out some preset gradients that other users have made for easy access!',
    openItem: 'presets',
  },
  {
    description:
      "I'll be down here letting you know if there's anything new. Happy gradient making!",
  },
];
