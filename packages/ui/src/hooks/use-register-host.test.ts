import { beforeEach, describe, expect, test, vi } from "bun:test";

import type { DeletedHostItem } from "@bat/shared";
import { act, renderHook } from "@testing-library/react";

const { registerHostMock, mutateMock } = vi.hoisted(() => ({
	registerHostMock: vi.fn(),
	mutateMock: vi.fn(),
}));
vi.mock("../api", () => ({ registerHostAPI: registerHostMock }));
vi.mock("swr", () => ({ useSWRConfig: () => ({ mutate: mutateMock }) }));

import { useRegisterHost } from "./use-register-host";

beforeEach(() => {
	registerHostMock.mockReset().mockResolvedValue({ ok: true });
	mutateMock.mockReset().mockResolvedValue(undefined);
});

describe("useRegisterHost", () => {
	test("clears deleted host from cache and refreshes hosts on success", async () => {
		const { result } = renderHook(() => useRegisterHost());
		await act(async () => expect(await result.current.registerHost("jp5.nocoo.cloud")).toBe(true));
		expect(registerHostMock).toHaveBeenCalledWith("jp5.nocoo.cloud");
		const updateDeleted = mutateMock.mock.calls[0]?.[1] as (
			current?: DeletedHostItem[],
		) => DeletedHostItem[] | undefined;
		expect(
			updateDeleted([
				{ host_id: "jp5.nocoo.cloud", deleted_at: 10 },
				{ host_id: "other", deleted_at: 5 },
			]),
		).toEqual([{ host_id: "other", deleted_at: 5 }]);
		expect(updateDeleted(undefined)).toBeUndefined();
		expect(mutateMock.mock.calls[1]).toEqual(["hosts"]);
		expect(result.current.registeringId).toBeNull();
		expect(result.current.error).toBeNull();
	});

	test("prevents duplicate requests while pending and handles empty ID", async () => {
		const { result } = renderHook(() => useRegisterHost());
		await act(async () => expect(await result.current.registerHost("")).toBe(false));
		expect(registerHostMock).not.toHaveBeenCalled();

		let resolve!: (value: { ok: true }) => void;
		registerHostMock.mockReturnValue(
			new Promise<{ ok: true }>((r) => {
				resolve = r;
			}),
		);
		let first: Promise<boolean> | undefined;
		await act(async () => {
			first = result.current.registerHost("jp5.nocoo.cloud");
			expect(await result.current.registerHost("jp5.nocoo.cloud")).toBe(false);
		});
		expect(result.current.registeringId).toBe("jp5.nocoo.cloud");
		await act(async () => {
			resolve({ ok: true });
			expect(await first).toBe(true);
		});
	});

	test("exposes retry error on failure and supports clearError", async () => {
		registerHostMock.mockRejectedValue(new Error("fail"));
		const { result } = renderHook(() => useRegisterHost());
		await act(async () => expect(await result.current.registerHost("jp5.nocoo.cloud")).toBe(false));
		expect(result.current.error).toContain("Could not re-enable");
		act(() => result.current.clearError());
		expect(result.current.error).toBeNull();
	});
});
