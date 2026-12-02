import { useEffect, useState } from 'react';

const phrases = [
	'uplifting marginalized voices',
	'advancing health and dignity',
	'building equal opportunities',
	'growing women-led movements',
];

export default function TypingHeadline() {
	const [phrase, setPhrase] = useState(phrases[0]);

	useEffect(() => {
		const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
		if (motionPreference.matches) return;

		let phraseIndex = 0;
		let characterIndex = phrases[0].length;
		let deleting = true;
		let timer = 0;

		const tick = () => {
			const current = phrases[phraseIndex];
			characterIndex += deleting ? -1 : 1;
			setPhrase(current.slice(0, characterIndex));

			if (deleting && characterIndex <= 0) {
				deleting = false;
				phraseIndex = (phraseIndex + 1) % phrases.length;
			}
			if (!deleting && characterIndex >= phrases[phraseIndex].length) deleting = true;

			const pause = characterIndex === phrases[phraseIndex].length ? 1500 : 48;
			timer = window.setTimeout(tick, pause);
		};

		timer = window.setTimeout(tick, 1800);
		return () => window.clearTimeout(timer);
	}, []);

	return (
		<h1 className="hero__headline font-display">
			<span className="sr-only">
				Igniting change by uplifting marginalized voices, advancing health and dignity,
				building equal opportunities, and growing women-led movements.
			</span>
			<span aria-hidden="true">
				Igniting change by <em>{phrase}</em>
				<span className="typing-caret" />
			</span>
		</h1>
	);
}
