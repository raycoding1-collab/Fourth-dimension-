import {Config} from '@remotion/cli/config';

// Software WebGL (SwiftShader via ANGLE): deterministic, no GPU needed.
Config.setChromiumOpenGlRenderer('swangle');
Config.setBrowserExecutable(
	process.env.REMOTION_BROWSER ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
);
Config.setVideoImageFormat('png');
Config.setConcurrency(2);
Config.setOverwriteOutput(true);
