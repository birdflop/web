import type { ServerTag } from './constants';

/** One line on what each gamemode is, shown at the top of its list page. */
export const TAG_INFO: Record<ServerTag, string> = {
  Survival:
    'Gather resources, build a base and play together in a world that keeps going when you log off.',
  Skyblock:
    'Start on a tiny floating island and expand it with generators, farms and trading.',
  Creative: 'Build with unlimited blocks, usually on your own plot.',
  PvP: 'Fight other players in arenas, duels or the open world.',
  PvE: 'Fight mobs, bosses and dungeons, with player fighting limited or off.',
  Factions: 'Team up, claim land and raid the bases of rival factions.',
  Prison:
    'Mine to earn money, rank up through the cells and unlock better mines.',
  Minigames: 'Play short rounds of different games from one lobby.',
  Bedwars:
    'Protect your bed, collect resources and break the other teams’ beds.',
  Skywars: 'Loot chests on floating islands and be the last player standing.',
  Anarchy: 'Play with few or no rules, where griefing and raiding are allowed.',
  Towny: 'Found a town, claim land with friends and join nations.',
  Economy: 'Earn money, run shops and trade with other players.',
  Roleplay: 'Play a character in a shared story or world.',
  Hardcore: 'Survive on the hardest difficulty, where death has lasting costs.',
  Vanilla: 'Play Minecraft close to how Mojang made it, with few changes.',
  Modded:
    'Play with mods or a modpack, which you usually install before joining.',
  Adventure: 'Follow quests, maps and custom worlds.',
  Parkour: 'Jump through courses and race for the best time.',
  Earth: 'Build towns and nations on a map of the real world.',
  KitPvP: 'Pick a kit of gear and fight straight away, with no grinding first.',
  Lifesteal:
    'Take a heart from every player you kill, and lose one each time you die.',
};
