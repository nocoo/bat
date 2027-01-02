import { ContentIsland, SidebarDrawer } from "@nocoo/basalt";
import { AppHeader, AppHeaderMenuButton, ProjectLinks } from "@nocoo/basalt/components/app-header";
import {
	AppMain,
	AppShell as BasaltAppShell,
	AppSkipLink,
} from "@nocoo/basalt/components/app-shell";
import { ThemeToggle } from "@nocoo/basalt/components/theme-toggle";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";

import { useIsMobile } from "@/hooks/use-mobile";

import { EnvironmentSwitch } from "./environment-switch";
import { MobileNavProvider, useMobileNav } from "./mobile-nav-context";
import { useAppHeaderBreadcrumbs } from "./route-breadcrumbs";
import { DesktopSidebarProvider, Sidebar } from "./sidebar";

interface AppShellProps {
	children: React.ReactNode;
}

function AppShellInner({ children }: AppShellProps) {
	const isMobile = useIsMobile();
	const breadcrumbs = useAppHeaderBreadcrumbs(isMobile);
	const menuTrigger = useRef<HTMLButtonElement>(null);
	const { mobileOpen, setMobileOpen } = useMobileNav();
	const { pathname } = useLocation();
	const [collapsed, setCollapsed] = useState(false);

	useEffect(() => {
		setMobileOpen(false);
	}, [pathname, setMobileOpen]);

	return (
		<BasaltAppShell>
			<AppSkipLink>Skip to main content</AppSkipLink>
			<div className="hidden md:flex">
				<DesktopSidebarProvider collapsed={collapsed} onCollapsedChange={setCollapsed}>
					<Sidebar ariaLabel="Main navigation" variant="desktop" />
				</DesktopSidebarProvider>
			</div>

			<SidebarDrawer
				open={mobileOpen}
				onOpenChange={setMobileOpen}
				returnFocusRef={menuTrigger}
				title="Navigation Menu"
				description="Browse bat dashboard pages"
			>
				<Sidebar
					ariaLabel="Main navigation drawer"
					variant="mobile"
					onNavigate={() => setMobileOpen(false)}
					onDismiss={() => setMobileOpen(false)}
				/>
			</SidebarDrawer>

			<AppMain>
				<AppHeader
					density="compact"
					titleAs="span"
					breadcrumbs={breadcrumbs}
					breadcrumbsLabel="Breadcrumb navigation"
					leading={
						<AppHeaderMenuButton
							ref={menuTrigger}
							label="Open navigation menu"
							onClick={() => setMobileOpen(true)}
							className="md:hidden"
						/>
					}
					actions={
						<>
							<EnvironmentSwitch />
							<ProjectLinks github="nocoo/bat" hexly="bat" name="Bat" />
							<ThemeToggle />
						</>
					}
				/>

				<ContentIsland className="bat-workspace">{children}</ContentIsland>
			</AppMain>
		</BasaltAppShell>
	);
}

export function AppShell({ children }: AppShellProps) {
	return (
		<MobileNavProvider>
			<AppShellInner>{children}</AppShellInner>
		</MobileNavProvider>
	);
}
