<section class="ks-section" aria-labelledby="ks-shape">
	<h2 id="ks-shape" class="ks-heading">3. Shape &amp; elevation</h2>

	<div class="ks-row">
		<div class="ks-box ks-sharp">
			<span class="ks-token">0 (default sharp)</span>
			<span class="ks-note">Cards, panels, inputs, gallery controls</span>
		</div>
		<div class="ks-box ks-rounded">
			<span class="ks-token">--radius-md</span>
			<span class="ks-note">Standalone .btn-primary / .btn-secondary</span>
		</div>
		<div class="ks-box ks-sharp">
			<span class="ks-token">Nested: sharp panel + sharp card</span>
			<div class="ks-nested-inner">
				<span class="ks-note">Inner surface (--color-bg-primary)</span>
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

	.ks-sharp {
		border-radius: 0;
	}

	.ks-rounded {
		border-radius: var(--radius-md);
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
