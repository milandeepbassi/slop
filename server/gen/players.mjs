/*
 * What an idea asks of a second player. The page uses this to say what Slop
 * can make before anything is spent, and the server to ask the model for it,
 * so both must read an idea in the same way.
 */
const several=/\b(?:multi[- ]?player|(?:2|two)[- ]?(?:players?|people|person)|pvp|1 ?(?:v|vs|on) ?1|one[- ]on[- ]one|head[- ]to[- ]head|co-?op|online|(?:with|against|versus|vs\.?|beat|battle|challenge|play|fight|race) (?:(?:a|an|my|your|their|his|her|another|other|real|\d+|two|three|four|some) )*(?:friends?|mates?|someone|people|persons?|players?|brother|sister|mum|dad|partner))\b/i
const alone=/\b(?:no|not|non|without|isn[’']?t|never)[- ](?:an? |be |any )*(?:multi[- ]?player|online)\b|\bsingle[- ]?player\b/i
const together=/\b(?:real[- ]?time|same time|simultaneous(?:ly)?|live|rac(?:e|es|er|ing)|shoot(?:er|ers|ing)?|fps|battle royale|mmo\w*|fight(?:er|ers|ing)?|co-?op|platformer|football|soccer|tennis|pong|hockey|dogfight\w*)\b/i
const crowd=/\b(?:(?:[3-9]|\d{2,}|three|four|five|six|eight|ten|many|lots of|several)[- ]?(?:real |other |online )?(?:players?|people|friends)|battle royale|mmo\w*|massive(?:ly)?)\b/i
const secret=/\b(?:poker|battle ?ships?|rummy|go fish|bluff\w*|(?:hidden|secret) (?:hands?|cards?|boards?|roles?|moves?|ships?)|werewolf|mafia|imposters?|impostors?)\b/i

export const wantsTwo=idea=>typeof idea==='string' && several.test(idea) && !alone.test(idea)
// The parts of such an idea that a match can't do yet.
export function beyondTurns(idea) {
  if(!wantsTwo(idea))return []
  return Object.entries({together,crowd,secret}).filter(([,words])=>words.test(idea)).map(([name])=>name)
}
export const twoPlayerBrief=idea=>wantsTwo(idea)
  ? '\nThis is for two people on two phones, so players is 2. They take turns on one shared board. Turn anything live, hidden or for more players into turns for two.' : ''
