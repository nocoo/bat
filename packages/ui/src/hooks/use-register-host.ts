import type { DeletedHostItem } from "@bat/shared";
import { useRef, useState } from "react";
import { useSWRConfig } from "swr";

import { registerHostAPI } from "../api";

export function useRegisterHost() {
	const { mutate } = useSWRConfig();
	const pending = useRef(false);
	const [registeringId, setRegisteringId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function registerHost(hostId: string): Promise<boolean> {
		if (pending.current || !hostId) return false;
		pending.current = true;
		setRegisteringId(hostId);
		setError(null);
		try {
			await registerHostAPI(hostId);
			await mutate<DeletedHostItem[]>(
				"deleted-hosts",
				(current) => current?.filter((item) => item.host_id !== hostId),
				{ revalidate: false },
			);
			await mutate("hosts");
			return true;
		} catch {
			setError("Could not re-enable this host ID. Refresh and try again.");
			return false;
		} finally {
			pending.current = false;
			setRegisteringId(null);
		}
	}

	return { registerHost, registeringId, error, clearError: () => setError(null) };
}
