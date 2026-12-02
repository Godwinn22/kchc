import { useEffect, useState } from 'react';

interface Props {
	dateTime: string;
}

export default function EventCountdown({ dateTime }: Props) {
	const [now, setNow] = useState<number | null>(null);

	useEffect(() => {
		const update = () => setNow(Date.now());
		update();
		const interval = window.setInterval(update, 1_000);
		return () => window.clearInterval(interval);
	}, []);

	if (now === null) return <p className="detail-countdown">Countdown begins shortly</p>;
	const remaining = new Date(dateTime).getTime() - now;
	if (remaining <= 0) return <p className="detail-countdown">This event is now underway.</p>;
	const days = Math.floor(remaining / 86_400_000);
	const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
	const minutes = Math.floor((remaining % 3_600_000) / 60_000);
	return <p className="detail-countdown">Starts in <strong>{days}d {hours.toString().padStart(2, '0')}h {minutes.toString().padStart(2, '0')}m</strong></p>;
}
