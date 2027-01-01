import type { FlopbirdStep } from './flopbird';

/**
 * Shared by RGBirdflop, its advanced mode and Animated TAB. Steps about
 * something the page doesn't have are skipped.
 */
const rgbGuide: FlopbirdStep[] = [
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

/**
 * What Flopbird shows on each page. The first and last steps have no element,
 * so he says hello and goodbye from his corner.
 */
export const flopbirdGuides: Record<string, FlopbirdStep[] | undefined> = {
  '/resources/rgb/': rgbGuide,
  '/resources/advancedrgb/': rgbGuide,
  '/resources/animtab/': rgbGuide,

  '/resources/banner/': [
    { description: "Hi! Let's make a banner together!" },
    {
      id: 'banner-colors',
      description: 'First, pick the color your banner starts with.',
      openItem: 'options',
    },
    {
      id: 'banner-patterns',
      description:
        'Press the plus to add a pattern, then click the pattern to change its shape and color. Out of ideas? Randomize makes a whole banner for you!',
      openItem: 'options',
    },
    {
      id: 'preview',
      description: 'This is how your banner will look in the game.',
      openItem: 'preview',
    },
    {
      id: 'output',
      description:
        'When you like it, click the command to copy it, then run it in Minecraft!',
    },
    {
      id: 'command-target-dropdown',
      description: 'You can put your design on a shield instead, too!',
    },
    { description: "That's all! I'll be down here if you need me." },
  ],

  '/resources/motd/': [
    {
      description:
        "Hi! Let's design your MOTD, the text players see under your server in their server list!",
    },
    {
      id: 'line1',
      description:
        'Type your message here. You get two lines, and Center lines the text up for you.',
    },
    {
      id: 'motd-colors',
      description:
        'Click a color to add it where your text cursor is. Everything you type after it gets that color!',
    },
    {
      id: 'motd-icon',
      description:
        "Upload a picture for your server's icon. Any image works, I'll make it the right size!",
    },
    {
      id: 'motd-preview',
      description: 'Check up here to see how it looks to players.',
    },
    {
      id: 'format-dropdown',
      description:
        "Pick the format you need. Leave it on server.properties if you aren't using a plugin for your MOTD.",
    },
    {
      id: 'output',
      description: 'Then click the result to copy it. All done!',
    },
    { description: "I'll be down here if you need me. Happy designing!" },
  ],

  '/serverlist/': [
    { description: "Hi! Let's find you a server to play on!" },
    {
      id: 'server-search',
      description: 'Looking for a server you know? Search for it here.',
    },
    {
      id: 'server-filters',
      description:
        'Or sort the list, and narrow it down by edition or by what you like to play.',
    },
    {
      id: 'filters',
      description:
        'There are more filters in here, such as region, language and version.',
    },
    {
      id: 'server-list',
      description:
        'Open a server to read about it and vote for it. Votes decide the ranking, which starts over every month!',
    },
    {
      id: 'add-server',
      description: 'Do you run a server? You can add it here for free!',
    },
    { description: 'Have fun out there!' },
  ],

  '/serverlist/submit/': [
    { description: "Hi! Let's get your server on the list!" },
    {
      id: 'server-name',
      description:
        "Start with your server's name. Anything with a star next to it is required.",
    },
    {
      id: 'description',
      description:
        'Tell players what makes your server special. This is what they read before they join!',
    },
    {
      id: 'banner-url',
      description: 'A banner helps your server stand out in the list.',
    },
    {
      id: 'java-host',
      description: 'This is the address players use to join.',
    },
    {
      id: 'votifier-host',
      description:
        'If your server runs NuVotifier, fill this in so players get rewards in the game for voting. You can also do it later.',
    },
    {
      description:
        'Your server shows up as soon as you submit it, and you can edit it any time. Good luck!',
    },
  ],

  '/resources/flags/': [
    { description: "Hi! Let's make a start script for your server!" },
    {
      id: 'file-name',
      description: "First, type the name of your server's jar file.",
    },
    {
      id: 'os-dropdown',
      description: 'Then choose what your server runs on.',
    },
    {
      id: 'software-dropdown',
      description: 'And which server software you use.',
    },
    {
      id: 'memory',
      description:
        'Drag this to how much RAM your server can use. Leave some for everything else on the computer!',
    },
    {
      id: 'flags-dropdown',
      description:
        "These are the flags that help your server run smoothly. If you're not sure, the one I picked is a good start.",
    },
    {
      id: 'output',
      description:
        "Here's your script! Put it in the same folder as your jar, then run it to start your server.",
    },
    { description: "That's it! I'll be down here if you need me." },
  ],

  '/resources/hardware/': [
    { description: "Hi! Let's find out how much RAM your server needs!" },
    {
      id: 'software-dropdown',
      description:
        'Start with your server software. Modded servers need a lot more memory.',
    },
    {
      id: 'players',
      description: 'How many players will be online at the same time?',
    },
    {
      id: 'view',
      description:
        'How far players can see makes a big difference. Lower it if you want to save some RAM.',
    },
    {
      id: 'hardware-result',
      description:
        "Here's my estimate! It's a rough one, so keep an eye on your server once it's running.",
    },
    { description: "I'll be down here if you need me!" },
  ],

  '/resources/plugins/': [
    { description: 'Hi! I can help you keep your plugins up to date!' },
    {
      id: 'plugin-servers',
      description:
        'Press the plus to add a server. You can keep a list of plugins for each one.',
    },
    {
      id: 'add-plugin',
      description: 'Add the plugins your server uses here.',
    },
    {
      id: 'check-plugin-updates',
      description: 'Then I can look for new versions of all of them at once.',
    },
    {
      description:
        'This tool is still new, so check an update yourself before you install it!',
    },
  ],

  '/resources/status/': [
    { description: "Hi! Let's check on a Minecraft server!" },
    { id: 'host', description: "Type the server's address here." },
    {
      id: 'edition-dropdown',
      description: 'Is it a Java or a Bedrock server?',
    },
    {
      id: 'port',
      description:
        "You only need this if the server doesn't use the usual port.",
    },
    {
      id: 'check-status',
      description:
        "Then press this to see if it's online, who's playing and its MOTD!",
    },
    { description: "I'll be down here if you need me!" },
  ],

  '/resources/analyze/': [
    { description: "Hi! Is your server lagging? Let's find out why!" },
    {
      id: 'spark-steps',
      description: 'Follow these steps on your server to get a link.',
    },
    {
      id: 'link',
      description:
        "Then paste the link here, and I'll suggest settings that could help.",
    },
    {
      description:
        'Some of them change how the game plays, so read up on a setting before you change it. Good luck!',
    },
  ],

  '/resources/animpreview/': [
    { description: "Hi! Let's see your TAB animation in action!" },
    {
      id: 'animation',
      description: "Paste the animation from TAB's config here.",
    },
    { id: 'animation-preview', description: 'And watch it play up here!' },
    {
      description:
        "Want to make a new one? Try Animated TAB, I'll help you there too!",
    },
  ],

  '/resources/animtexture/': [
    { description: "Hi! Let's turn a GIF into a Minecraft texture!" },
    {
      id: 'fileInput',
      description: 'Pick a GIF or some images from your device.',
    },
    { id: 'urlInput', description: 'Or paste a link to one here.' },
    { id: 'name', description: 'Give your texture a name.' },
    {
      id: 'links',
      description:
        'Then download both files. They go in the same folder in your resource pack!',
    },
    {
      id: 'resource-pack',
      description:
        'Or press this to get a finished resource pack with all of your textures in it.',
    },
    { description: "I'll be down here if you need me. Have fun!" },
  ],
};
