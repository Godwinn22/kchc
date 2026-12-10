import { useEffect, useState } from 'react';
import type { EventRecord } from '../data/types';

interface Props {
	events: EventRecord[];
}

function Countdown({ dateTime }: { dateTime: string }) {
	const [now, setNow] = useState<number | null>(null);

	useEffect(() => {
		const update = () => setNow(Date.now());
		update();
		const interval = window.setInterval(update, 1000);
		return () => window.clearInterval(interval);
	}, []);

	if (now === null) return <span className="event-countdown">Countdown begins shortly</span>;
	const remaining = new Date(dateTime).getTime() - now;
	if (remaining <= 0) return <span className="event-countdown">Starting now</span>;
	const days = Math.floor(remaining / 86_400_000);
	const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
	const minutes = Math.floor((remaining % 3_600_000) / 60_000);
	const seconds = Math.floor((remaining % 60_000) / 1_000);
	const label = `${days}d ${hours.toString().padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`;

	return <time className="event-countdown" dateTime={dateTime}>Starts in {label}</time>;
}

export default function UpcomingEvents({ events }: Props) {
	const datedEvents = events.filter(
		(event): event is EventRecord & { start_datetime: string } => Boolean(event.start_datetime),
	);
	const nearestEvent = datedEvents[0];

	if (datedEvents.length === 0) {
		return (
			<aside className="public-empty-state public-empty-state--compact" aria-label="No upcoming events">
				<span className="public-empty-state__icon" aria-hidden="true">
					<svg viewBox="0 0 48 48" fill="none"><rect x="7" y="11" width="34" height="30" rx="6" stroke="currentColor" strokeWidth="2.5" /><path d="M15 7v8M33 7v8M8 20h32M16 27h5M27 27h5M16 34h5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
				</span>
				<div className="public-empty-state__content">
					<p className="public-empty-state__eyebrow">Stay connected</p>
					<h3>No upcoming events announced</h3>
					<p className="public-empty-state__description">There are no future public dates listed right now. Browse the event archive for past gatherings, and check back for confirmed announcements.</p>
					<a className="public-empty-state__action" href="/events/#event-archive">Explore the event archive <span aria-hidden="true">↗</span></a>
				</div>
			</aside>
		);
	}

	return (
		<div className="event-grid">
			{datedEvents.map((event, index) => {
				const date = new Date(event.start_datetime);
				const day = new Intl.DateTimeFormat('en-NG', { day: '2-digit', timeZone: 'Africa/Lagos' }).format(date);
				const month = new Intl.DateTimeFormat('en-NG', { month: 'short', timeZone: 'Africa/Lagos' }).format(date);
				return (
					<article className="event-card" key={event.id}>
						<div className="event-card__date" aria-label={`Date sample: ${day} ${month}`}>
							<span>{day}</span><small>{month}</small>
						</div>
						<div className="event-card__body">
							{event.cover_image && <img className="event-card__cover" src={event.cover_image} alt={`Cover image for ${event.title}`} width="960" height="640" loading="lazy" />}
							{event.preview_only && <span className="sample-label">Sample content</span>}
							<h3>{event.title}</h3>
							{event.location && <p className="event-card__location">{event.location}</p>}
							{index === 0 && nearestEvent?.id === event.id && <Countdown dateTime={event.start_datetime} />}
							<a className="text-link" href={`/events/${event.slug}/`}>
								Event details <span aria-hidden="true">↗</span>
							</a>
						</div>
					</article>
				);
			})}
		</div>
	);
}
