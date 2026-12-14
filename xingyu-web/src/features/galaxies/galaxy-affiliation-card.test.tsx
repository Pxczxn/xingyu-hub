import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import { GalaxyAffiliationCard } from "./components/GalaxyAffiliationCard";

vi.mock("@/api/galaxies/galaxies.api", () => ({
  galaxiesApi: {
    listAffiliatedGalaxies: vi.fn(),
  },
}));

const mockedApi = vi.mocked(galaxiesApi);

describe("GalaxyAffiliationCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders affiliated galaxies with links", async () => {
    mockedApi.listAffiliatedGalaxies.mockResolvedValue([
      {
        id: "g-1",
        slug: "rust",
        name: "Rust 星系",
        official: true,
        joinMode: "OPEN",
        memberCount: 10,
      },
    ]);

    render(
      <MemoryRouter>
        <GalaxyAffiliationCard objectType="ARTICLE" objectId="art-1" />
      </MemoryRouter>,
    );

    expect(await screen.findByText("所属星系")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Rust 星系/ });
    expect(link).toHaveAttribute("href", "/galaxies/rust");
  });

  it("renders nothing when there are no affiliated galaxies", async () => {
    mockedApi.listAffiliatedGalaxies.mockResolvedValue([]);

    const { container } = render(
      <MemoryRouter>
        <GalaxyAffiliationCard objectType="SERIES" objectId="ser-1" />
      </MemoryRouter>,
    );

    await vi.waitFor(() => {
      expect(mockedApi.listAffiliatedGalaxies).toHaveBeenCalledWith("SERIES", "ser-1");
    });
    expect(container.firstChild).toBeNull();
  });
});
