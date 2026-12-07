import {useMemo} from 'react';
import {useVideoConfig} from 'remotion';
import {projector, type CamSpec} from './camera';

export const useProjector = (cam: CamSpec) => {
	const {width, height} = useVideoConfig();
	return useMemo(() => projector(cam, width, height), [JSON.stringify(cam), width, height]);
};
