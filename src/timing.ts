// Act lengths in seconds. PLACEHOLDER until the narration exists: step 2
// replaces these (and every beat inside the acts) with values from the
// narration's word-level timestamps (timing/narration.json).
export const ACTS = [
	{id: 'Act0', title: 'Cold open', seconds: 20, still: 16.5},
	{id: 'Act1', title: 'Climbing the dimensions', seconds: 40, still: 29.6},
	{id: 'Act2', title: 'The Flatlanders', seconds: 50, still: 44},
	{id: 'Act3', title: "Our block, and whose 'now'?", seconds: 70, still: 26},
	{id: 'Act4', title: 'The cosmic speed limit', seconds: 40, still: 30.1},
	{id: 'Act5', title: 'The strange geometry of time', seconds: 55, still: 47},
	{id: 'Act6', title: 'Gravity is bent time', seconds: 40, still: 29},
	{id: 'Act7', title: 'You', seconds: 30, still: 20},
] as const;

export type ActId = (typeof ACTS)[number]['id'];
export const PREVIEW_FPS = 30;
