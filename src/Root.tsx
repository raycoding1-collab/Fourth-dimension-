import React from 'react';
import {Audio, Composition, Series, staticFile} from 'remotion';
import {ACTS, PREVIEW_FPS} from './timing';
import {Act0} from './acts/Act0';
import {Act1} from './acts/Act1';
import {Act2} from './acts/Act2';
import {Act3} from './acts/Act3';
import {Act4} from './acts/Act4';
import {Act5} from './acts/Act5';
import {Act6} from './acts/Act6';
import {Act7} from './acts/Act7';

export const COMPONENTS: Record<string, React.FC> = {Act0, Act1, Act2, Act3, Act4, Act5, Act6, Act7};

const frames = (s: number) => Math.round(s * PREVIEW_FPS);

/** The master sequence: one composition per act, assembled. */
const Film: React.FC = () => (
	<>
	<Audio src={staticFile('audio/mix.wav')} />
	<Series>
		{ACTS.map((a) => (
			<Series.Sequence key={a.id} durationInFrames={frames(a.seconds)} name={`${a.id}: ${a.title}`}>
				{React.createElement(COMPONENTS[a.id])}
			</Series.Sequence>
		))}
	</Series>
	</>
);

export const RemotionRoot: React.FC = () => (
	<>
		{ACTS.map((a) => (
			<Composition key={a.id} id={a.id} component={COMPONENTS[a.id]} width={1920} height={1080} fps={PREVIEW_FPS} durationInFrames={frames(a.seconds)} />
		))}
		<Composition id="Film" component={Film} width={1920} height={1080} fps={PREVIEW_FPS} durationInFrames={ACTS.reduce((s, a) => s + frames(a.seconds), 0)} />
	</>
);
