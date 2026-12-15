/** Player intent, produced by MobileInputController (or by tests / replays). */
export interface SkierInput {
  steer: number; // -1..1  lean/edge left-right (left joystick X)
  lean: number; // -1..1  +1 = lean back / load the rope, -1 = forward (left joystick Y)
  load: boolean; // pop button held = crouch/load; release = extend (pop)
  flip?: number; // -1..1 somersault wind-up while loading: + = front flip, - = back flip (right pad vertical drag)
  leg?: boolean; // stepover: lift the free leg over the line (hold)
  skiLine?: boolean; // ski-line: tuck the ski up over the line in the air (hold)
  rotate?: number; // -1..1 body/ski rotation (right pad drag). + = clockwise seen from above (toward the right)
}
export const NEUTRAL_INPUT: SkierInput = { steer: 0, lean: 0, load: false, rotate: 0, flip: 0 };

export type FallReason =
  | 'none'
  | 'fell-forward'
  | 'fell-backward'
  | 'lost-balance-sideways'
  | 'caught-edge'
  | 'handle-pulled-away'
  | 'hard-landing'
  | 'bad-landing-orientation'
  | 'landed-mid-flip'
  | 'toe-strap-pulled-off'
  | 'released';

export const FALL_TEXT: Record<FallReason, string> = {
  'none': '',
  'fell-forward': 'Fell forward — the rope pulled you over. Tip: pull the stick DOWN (lean back) when the rope comes tight after a wake crossing',
  'fell-backward': 'Fell backward — leaned back too far',
  'lost-balance-sideways': 'Lost balance sideways — lean did not match the ski forces',
  'caught-edge': 'Caught an edge — ski slid sideways with the edge digging in',
  'handle-pulled-away': 'Handle pulled from hands — rope load too high',
  'hard-landing': 'Landing too hard. Tip: let the stick go (flat ski) as you reach the wake, and hold the pad in the air to bend your knees for the landing',
  'bad-landing-orientation': 'Landed with the ski sideways to travel',
  'landed-mid-flip': 'Landed before the flip was complete',
  'toe-strap-pulled-off': 'Toe strap pulled off the foot — rope load too high',
  'released': 'Released the rope',
};
