import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

jest.mock("../../../../context/RealmContext", () => ({
  useRealm: () => ({ realm: "master", setRealm: jest.fn() }),
}));

jest.mock("../../RealmSelector", () => () => <div data-testid="realm" />);

jest.mock("../../../../../public/images/logo.png", () => "logo.png");

import Sidebar from "../Sidebar";

describe("Sidebar responsive drawer", () => {
  it("applies open drawer class when isMobileNavOpen", () => {
    const { container, rerender } = render(
      <Sidebar
        toolName="tbPAM"
        navigation={[]}
        currentPath="/pam"
        isMobileNavOpen={false}
        onCloseMobileNav={jest.fn()}
      />
    );
    const root = container.firstChild;
    expect(root.className).toMatch(/rp-drawer/);
    expect(root.className).not.toMatch(/rp-drawer-open/);
    rerender(
      <Sidebar
        toolName="tbPAM"
        navigation={[]}
        currentPath="/pam"
        isMobileNavOpen
        onCloseMobileNav={jest.fn()}
      />
    );
    expect(container.firstChild.className).toMatch(/rp-drawer-open/);
  });

  it("closes mobile nav then navigates", () => {
    const onNavigate = jest.fn();
    const onCloseMobileNav = jest.fn();
    render(
      <Sidebar
        toolName="tbPAM"
        navigation={[{ id: "1", name: "Home", href: "/pam" }]}
        currentPath="/other"
        onNavigate={onNavigate}
        isMobileNavOpen
        onCloseMobileNav={onCloseMobileNav}
      />
    );
    fireEvent.click(screen.getByText("Home"));
    expect(onCloseMobileNav).toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith("/pam");
  });
});
