export type NavItem = {
	href: string;
	label: string;
};

/** Parent crumb for pages the About page lists as its sub-pages. */
export const aboutCrumb: NavItem = { href: "/about", label: "About" };

export const socialIconKinds = [
	"person",
	"mail",
	"terminal",
	"balloon",
	"flask",
] as const;

export type SocialIcon = (typeof socialIconKinds)[number];

export type SocialLink = NavItem & {
	icon: SocialIcon;
};

export const socialNavItems: SocialLink[] = [
	{
		href: "https://lab.andrei.bio",
		label: "Lab",
		icon: "flask",
	},
	{
		href: "https://github.com/andreicstoica/",
		label: "GitHub",
		icon: "terminal",
	},
	{
		href: "https://www.linkedin.com/in/andrei-c-stoica/",
		label: "LinkedIn",
		icon: "person",
	},
	{
		href: "https://andreisthoughts.substack.com/",
		label: "Substack",
		icon: "mail",
	},
	{
		href: "https://x.com/andreistoica_",
		label: "Twitter (X)",
		icon: "balloon",
	},
];
