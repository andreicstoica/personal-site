export type WhenNotToUse = {
	when: string;
	why: string;
	instead: string;
};

export type MaxPerViewLimit = {
	prop: string;
	value: string;
	max: number;
};

export type ComponentLimits = {
	maxLabelChars?: number;
	maxPerView?: MaxPerViewLimit;
};

export type ComponentMeta = {
	component: string;
	whenNotToUse: WhenNotToUse[];
	limits?: ComponentLimits;
	aliases?: string[];
	replaces?: string[];
	allowedClasses?: string[];
	allowedStyles?: string[];
	example: string;
};
