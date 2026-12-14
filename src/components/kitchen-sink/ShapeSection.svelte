<section class="ks-section" aria-labelledby="ks-shape">
	<h2 id="ks-shape" class="ks-heading">3. Shape &amp; elevation</h2>

	<div class="ks-row">
		<div class="ks-box">
			<span class="ks-token">0 (sharp everywhere)</span>
			<span class="ks-note">Buttons, cards, tags, panels, selects, and gallery controls all share 0px corners.</span>
		</div>
		<div class="ks-box">
			<span class="ks-token">Nested surfaces</span>
			<div class="ks-nested-inner">
				<span class="ks-note">--color-bg-primary inside --color-bg-sunken</span>
			</div>
		</div>
	</div>

	<div class="ks-shadow-grid">
		<div class="ks-shadow-card ks-el-button">
			<span class="ks-token">--elevation-button-hover</span>
		</div>
		<div class="ks-shadow-card ks-el-launcher">
			<span class="ks-token">--elevation-guide-launcher</span>
		</div>
		<div class="ks-shadow-card ks-el-drawer">
			<span class="ks-token">--elevation-drawer</span>
		</div>
		<div class="ks-shadow-card ks-el-sheet">
			<span class="ks-token">--elevation-sheet</span>
		</div>
		<div class="ks-shadow-card ks-el-media">
			<span class="ks-token">--elevation-gallery-media</span>
		</div>
	</div>
</section>

<style>
	.ks-section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-block: var(--spacing-md);
		border-top: 1px solid var(--color-divider);
	}

	.ks-heading {
		font-size: var(--text-lg);
		font-weight: 600;
		margin: 0;
	}

	.ks-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--spacing-sm);
	}

	.ks-box {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-sm);
		background: var(--color-bg-sunken);
		border: 1px solid var(--color-divider);
	}

	.ks-nested-inner {
		padding: var(--spacing-xs) var(--spacing-sm);
		background: var(--color-bg-primary);
		border: 1px solid var(--color-divider);
	}

	.ks-token {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.ks-note {
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
	}

	.ks-shadow-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: var(--spacing-md);
		padding: var(--spacing-sm);
		background: var(--color-bg-sunken);
		border: 1px solid var(--color-divider);
	}

	.ks-shadow-card {
		display: flex;
		align-items: center;
		min-height: 4rem;
		padding: var(--spacing-xs) var(--spacing-sm);
		background: var(--color-bg-primary);
	}

	.ks-el-button {
		box-shadow: var(--elevation-button-hover);
	}

	.ks-el-launcher {
		box-shadow: var(--elevation-guide-launcher);
	}

	.ks-el-drawer {
		box-shadow: var(--elevation-drawer);
	}

	.ks-el-sheet {
		box-shadow: var(--elevation-sheet);
	}

	.ks-el-media {
		box-shadow: var(--elevation-gallery-media);
	}
</style>
