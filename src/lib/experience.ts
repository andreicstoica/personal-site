import type { Experience } from "./types";

/** The home page's two lead paragraphs. Links carry their classes here, so
 *  the copy renders as written. */
export const personalStatement: [intro: string, focus: string] = [
	`I'm a builder with a background in product, VC, design, and full-stack development. I work best shaping early ideas through quick iteration with others, especially when exploring new technologies. Get to know me <a class='lead-link' href='/about'>outside work</a>, or explore the <a class='lead-link' href='/canon'>people and ideas</a> that inspire me.`,
	`Lately I’ve been exploring simpler and more intuitive AI interface design, and have been writing about it on my <a class='lead-link' target='_blank' rel='noopener' href='https://blog.andrei.bio/'>blog</a> and posting experiments in my <a class='lead-link' target='_blank' rel='noopener' href='https://lab.andrei.bio/'>lab</a>. I care about how things feel and the side effects systems create, not just how they function.`,
];

export const experiences: Experience[] = [
	{
		type: "work",
		name: "Liftoff",
		tags: ["work", "code"],
		role: "Founding Product Engineer",
		startDate: "2026",
		endDate: "...",
		description:
			"Building end-to-end AI-powered features at [Liftoff](https://onliftoff.com)",
		images: ["liftoff-1.webp"],
	},
	{
		type: "personal",
		name: "Personal software",
		tags: ["design", "code"],
		role: "Designer & Developer",
		startDate: "2026",
		endDate: "...",
		description: `Selected Projects:
- [Cubby](https://decentespresso.com/commons/skins/cubby-skin) – a custom interface for controlling my Decent espresso machine
- {{project:daybook}} – a customized morning and evening journal for my iPhone
- {{project:smeed}} – a variable-speed podcast and audiobook player inspired by Overcast
- Andrei Software Services – my Linux server for everything I self-host`,
		images: [
			"cubby.webm",
			"smeed.webp",
			"smeed-speed.webp",
			"daybook-evening.webp",
		],
		projects: [
			{ projectId: "daybook", displayText: "Daybook" },
			{ projectId: "smeed", displayText: "Smeed" },
		],
	},
	{
		type: "work",
		name: "Freelance Engineer",
		tags: ["work", "code"],
		role: "Full Stack Software Engineer",
		startDate: "2025",
		description: `Software engineering work across various industries including med-tech and research platforms. Focused on quickly shipping performant web applications and improving user experience.
		<br><br>
Selected Projects:
- {{project:stance-health}} – chronic health therapy med-tech startup
- {{project:holdfast-network}} – NOAA aquaculture research platform`,
		images: ["stance-health-1.webp", "holdfast-1.webp"],
		projects: [
			{ projectId: "stance-health", displayText: "Stance Health" },
			{ projectId: "holdfast-network", displayText: "Holdfast Network" },
		],
	},
	{
		type: "personal",
		name: "Fractal AI Accelerator",
		tags: ["personal", "code"],
		role: "Software Engineer",
		startDate: "2025",
		description: `Spent 60+ hours a week for 3 months building web and mobile apps with TypeScript, Next.js, and React Native. <span class="speed-highlight">All built within 6 days</span>. Video walkthrough: [2025 Project Highlights](https://blog.andrei.bio/p/2025-project-highlights)
<br><br>
Selected Projects:
- {{project:refract}} – reflective AI journal that helps you go deeper
- {{project:blob-game}} – clicker game built with TS/React
- {{project:courtly}} – tennis practice session (AI generated) React Native and web app
- {{project:algos-visualized}} – visualized using Framer Motion and CSS animations
- {{project:tarot-chat}} – daily tarot reading chat website`,
		images: [
			"refract-anim.webm",
			"blob-game.webm",
			"tarot-response.webm",
			"fractal-2.webp",
			"courtly-ios-home.webp",
			"blob-end.webp",
		],
		projects: [
			{ projectId: "blob-game", displayText: "Blob Game" },
			{ projectId: "courtly", displayText: "Courtly" },
			{ projectId: "algos-visualized", displayText: "Algos, Visualized" },
			{ projectId: "refract", displayText: "Refract" },
		],
	},
	{
		type: "work",
		name: "NBCUniversal",
		tags: ["product", "media"],
		role: "Product Manager",
		startDate: "2024",
		endDate: "2025",
		description:
			"Worked with Standards to define what constitutes a fact. That question came up while I was leading discovery for an AI-assisted fact-checking tool for journalists and producers. I also evaluated AI-native scheduling software for the NBCU News Group.",
		images: ["nbc-1.webp"],
	},
	{
		type: "other",
		name: "Sfânt Coffee",
		tags: ["personal", "coffee"],
		role: "Founder & Barista",
		startDate: "2024",
		endDate: "...",
		description:
			"Created a popup coffee shop based in NYC, serving modern coffee drinks and baked goods. Each popup features specialty coffee from local roasters, and a unique 'special' drink I create. Profits are donated to charity.",
		images: ["sfant-1.webp", "sfant-2.webp", "sfant-3.webp"],
	},
	{
		type: "work",
		name: "Warner Bros. Discovery",
		tags: ["product", "media"],
		role: "Product Manager",
		startDate: "2023",
		endDate: "2024",
		description:
			"Helped create WBD's first APM cohort and served as lead PM for digital products across Turner, Discovery, and WarnerMedia. Helped move those products onto a shared platform and worked on a free, ad-supported streaming TV service.",
		images: ["wb-1.webp", "wb-2.webp"],
	},
	{
		type: "school",
		name: "Rationale",
		tags: ["writing"],
		role: "Writer & Researcher",
		startDate: "2023",
		description:
			"To graduate, I wrote a paper that bounded my studies (and self-named degree). Rather than making an argument, the paper laid out discussion topics for my thesis defense, a 'colloquium' that lasted over three hours.",
	},
	{
		type: "school",
		name: "RunChuck",
		tags: ["personal"],
		role: "Developer, Designer",
		startDate: "2022",
		description:
			"RunChuck is a playful take on tracking heart rate during your run. Instead of over-fixating on a number (what does 171 really mean?), RunChuck slowly changes a ring of LEDs to different colors to tell you how hard you're working. Final project for NYU ITP's 'Interaction as Art Medium' course.",
		images: ["runchuck-1.webp", "runchuck-2.webp", "runchuck-3.webp"],
	},
	{
		type: "work",
		name: "BlocPower",
		tags: ["product", "growth"],
		role: "Product Manager",
		startDate: "2021",
		description:
			"a16z internship placement. Used Hotjar to find where visitors dropped off and redesigned the site around different customer groups. Turned test results into a product spec that helped secure funding for a full relaunch. Worked with Growth Marketing on landing pages for national ad campaigns.",
		images: ["blocpower-1.webp"],
	},
	{
		type: "work",
		name: "Anthos Capital",
		tags: ["advising", "venture"],
		role: "Venture Fellow",
		startDate: "2021",
		description:
			"Built product research library for Anthos Capital's portfolio companies. Advised ESG product strategy.",
	},
	{
		type: "personal",
		name: "Lumber Sans",
		tags: ["personal", "design"],
		role: "Type Designer",
		startDate: "2020",
		description:
			"Quarantine passion project: hand-built a bespoke all-caps typeface in Glyphs 3, drawing on wood-block printing heritage and Pacific Northwest timber culture. Features hand-carved curves; optimized for headings and posters. Deployed as the primary accent font across my personal site! Inspiration sources: National Park Service signage (Standards Manual 'Parks' book) and avant-garde font archives.",
		images: ["lumber-1.webp"],
	},
	{
		type: "work",
		name: "Autodesk",
		tags: ["product", "growth"],
		role: "Product Manager",
		startDate: "2019",
		description:
			"Led community marketing, user research, and product. Gathered feedback from 100+ students and mentors at four Autodesk Day events and co-led the resulting redesign with engineering. Co-designed an exhibit for the Oregon Museum of Science and Industry, building a Tinkercad library kids used to arrange classroom furniture on iPads.",
		images: ["autodesk-1.webp", "autodesk-2.webp"],
	},
	{
		type: "work",
		name: "XXcelerate Women",
		tags: ["venture"],
		role: "Writing & Ops Intern",
		startDate: "2018",
		images: ["xxcelerate-1.webp"],
		description:
			"As a writing intern for the XXcelerate Women Fund 1, I wrote founder covers for their blog and email marketing, helped research prospective investments, and helped organize events. A highlight was securing Senator Ron Wyden as a keynote speaker for an annual event.",
	},
	{
		type: "other",
		name: "WashPod",
		tags: ["electrical engineering", "fundraising"],
		role: "Project Lead",
		startDate: "2017",
		description:
			"WashPod is a solar-powered mobile laundry and shower unit for people experiencing homelessness in Portland. It was a Lexus Eco Challenge finalist and won a $10,000 prize. Led a five-person electrical team. Designed and wired the solar power system with a backup propane generator for winter. Deployed the first WashPod at Right 2 Dream Too pod village for year-round use.",
		images: ["washpod-1.webp", "washpod-2.webp", "washpod-3.webp"],
	},
];
