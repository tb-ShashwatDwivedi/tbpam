import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Bell,
  User,
  LogOut,
  Loader2,
  Search,
  Command,
  Shield,
  Users,
  AlertTriangle,
  Settings,
  BadgeCheck,
  ExternalLink,
  Book,
  BadgeQuestionMark,
  Menu,
} from "lucide-react";
import ThemeToggle from "../ThemeToggle";
import CommandPalette from "../CommandPalette";
import { useUser } from "../contexts/UserContext";
import FormSelect from "../FormSelect";
import LicensePanel from "../license/LicensePanel";
import { fetchConfig } from "../../../config";

const SELECTED_CATEGORY_STORAGE_KEY = "selectedCategory";

export default function Header({ onLogout, onNavigate, config, productName, onMenuClick, isMobileNavOpen = false }) {
  const { user, logout, userProfile } = useUser();
  const logoutInProgressRef = useRef(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isProductsDropdownOpen, setIsProductsDropdownOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(SELECTED_CATEGORY_STORAGE_KEY);
      if (saved) return saved;
    }
    return getCategoryFromRoute() || "";
  });
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isLicenseOpen, setIsLicenseOpen] = useState(false);
  const [hasEpsViolation, setHasEpsViolation] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [products, setProducts] = useState({
    Threat: [],
  });
  const isPam = localStorage.getItem("isPam") //checking if pam is enabled
  const { isAuthenticated } = useUser();
  const [epsData, setEpsData] = useState(null);
  const [showTbWiki, setShowTbWiki] = useState(() => {
    const saved = localStorage.getItem("show_tbwiki");
    return saved !== null ? JSON.parse(saved) : true;
  });

  const toggleTbWiki = () => {
    setShowTbWiki(prev => {
      const next = !prev;
      localStorage.setItem("show_tbwiki", JSON.stringify(next));
      return next;
    });
  };

  console.log("isPam", isPam);


  // TODO: change this to your actual target URL
  const handleOpenExternalTool = () => {
    const targetUrl = "https://tbwiki.tech-bridge.biz"; // <- set your URL here
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  };

  const [currentPath, setCurrentPath] = useState(
    typeof window !== "undefined" ? window.location.pathname : ""
  );



  // Update selected category based on current route
  useEffect(() => {
    if (logoutInProgressRef.current) return;
    if (!isAuthenticated) window.location.href = "/login";
  }, [isAuthenticated]);

  // const parseConfigProducts = async () => {
  //   try {
  //     // If config prop is passed, use it; otherwise fetch from config
  //     let configData;
  //     configData = await fetchConfig();
  //     configData = JSON.parse(configData.Configuration);



  //     const products = {};
  //     const pushProduct = (category, product) => {
  //       if (!products[category]) products[category] = [];
  //       if (!products[category].includes(product)) {
  //         products[category].push(product);
  //       }
  //     };
  //     if (Array.isArray(configData)) {
  //       configData.forEach((item) => {
  //         if (item.siem) {
  //           if (item.siem.comprehensive === "1") pushProduct("Threat", "tbSIEM");
  //         }
  //         if (item.va === "1") pushProduct("Risk", "tbVA");
  //         if (item.patch === "1") pushProduct("Risk", "tbPatch");
  //         if (item.patchmanager === "1") pushProduct("Risk", "tbPatchManager");
  //         if (item.nac === "1") pushProduct("Identity", "tbNAC");
  //         if (item.iam === "1") pushProduct("Identity", "tbIAM");
  //         if (item.ueba === "1") pushProduct("Threat", "tbUEBA");
  //         if (item.pam === "1") pushProduct("Identity", "tbPAM");
  //         if (item.third === "1") pushProduct("Others", "Third Party");
  //         if (item.soar === "1") pushProduct("Threat", "tbSOAR");
  //       });
  //     }
  //     // setEnabledProucts(products)
  //     return products;
  //   } catch (error) {
  //     console.error("Error parsing config:", error);
  //     return {
  //       Threat: [],
  //     };
  //   }
  // };
  useEffect(() => {
    if (!userProfile?.role_assignments) return;

    const categorizedProducts = {
      Threat: [],
      Identity: [],
      Risk: [],
      Others: [],
    };

    const productCategoryMap = {
      tbsiem: "Threat",
      tbueba: "Threat",
      tbsoar: "Threat",

      tbnac: "Identity",
      tbiam: "Identity",
      tbpam: "Identity",

      tbva: "Risk",
      // tbpatch: "Risk",
      tbpatchmanager: "Risk",

      thirdparty: "Others",
    };

    const productLabelMap = {
      tbsiem: "tbSIEM",
      tbueba: "tbUEBA",
      tbsoar: "tbSOAR",

      tbnac: "tbNAC",
      tbiam: "tbIAM",
      tbpam: "tbPAM",

      tbva: "tbVA",
      // tbpatch: "tbPatchManager",
      tbpatchmanager: "tbPatchManager",

      thirdparty: "Third Party",
    };

    userProfile.role_assignments.forEach((assignment) => {
      assignment?.role?.product?.forEach((prod) => {
        let value = prod?.value?.toLowerCase();
        if (value === "tbsyslog") {
          value = "tbsiem";
        }
        else if (value === "tbpatch") {
          value = "tbpatchmanager";

        }

        const category = productCategoryMap[value];
        const productName = productLabelMap[value];

        if (
          category &&
          productName &&
          !categorizedProducts[category].includes(productName)
        ) {
          categorizedProducts[category].push(productName);
        }
      });
    });

    setProducts(categorizedProducts);
  }, [userProfile]);
  const categoryOptions = useMemo(() => {
    const labelMap = {
      Threat: "Threat Management",
      Identity: "Identity Management",
      Risk: "Risk Management",
      Others: "Others",
    };
    return Object.entries(products || {})
      .filter(([, values]) => Array.isArray(values) && values.length > 0)
      .map(([value]) => ({
        value,
        label: labelMap[value] || value,
      }));
  }, [products]);

  function getProductFromRoute(pathname) {
    if (!pathname) return null;
    const routeToProduct = {
      "/siem": "tbSIEM",
      "/ueba": "tbUEBA",
      "/soar": "tbSOAR",
      "/nac": "tbNAC",
      "/iam": "tbIAM",
      "/pam": "tbPAM",
      "/va": "tbVA",
      // "/patch": "tbPatch",
      "/tbpatchmanager": "tbPatchManager",
      "/thirdParty": "Third Party",
    };
    // Check if pathname starts with any route
    for (const [route, product] of Object.entries(routeToProduct)) {
      if (pathname.startsWith(route)) {
        return product;
      }
    }
    return null;
  }

  // Get category from product
  function getCategoryFromProduct(product) {
    if (!product) return null;
    const productToCategory = {
      tbSIEM: "Threat",
      tbUEBA: "Threat",
      tbSOAR: "Threat",
      tbNAC: "Identity",
      tbIAM: "Identity",
      tbPAM: "Identity",
      tbVA: "Risk",
      // tbPatch: "Risk",
      tbPatchManager: "Risk",
      "Third Party": "Others",
    };
    return productToCategory[product] || null;
  }

  // Get category from current route
  function getCategoryFromRoute() {
    if (typeof window === "undefined") return null;
    const pathname = window.location.pathname;
    const product = getProductFromRoute(pathname);
    return getCategoryFromProduct(product);
  }
  useEffect(() => {
    const updatePath = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener("popstate", updatePath);

    // Patch pushState & replaceState (important for MF routing)
    const originalPush = history.pushState;
    const originalReplace = history.replaceState;

    history.pushState = function (...args) {
      originalPush.apply(this, args);
      updatePath();
    };

    history.replaceState = function (...args) {
      originalReplace.apply(this, args);
      updatePath();
    };

    return () => {
      window.removeEventListener("popstate", updatePath);
      history.pushState = originalPush;
      history.replaceState = originalReplace;
    };
  }, []);

  useEffect(() => {
    if (categoryOptions.length === 0) {
      setSelectedCategory("");
      return;
    }
    const hasCurrentSelection =
      !!selectedCategory && categoryOptions.some((o) => o.value === selectedCategory);
    if (hasCurrentSelection && products?.[selectedCategory]?.length > 0) return;

    const saved = localStorage.getItem(SELECTED_CATEGORY_STORAGE_KEY);
    const savedIsValid =
      !!saved &&
      categoryOptions.some((option) => option.value === saved) &&
      products?.[saved]?.length > 0;
    if (savedIsValid) {
      setSelectedCategory(saved);
      return;
    }

    const categoryFromRoute = getCategoryFromRoute();
    const routeIsValid =
      !!categoryFromRoute &&
      categoryOptions.some((option) => option.value === categoryFromRoute) &&
      products?.[categoryFromRoute]?.length > 0;
    if (routeIsValid) {
      setSelectedCategory(categoryFromRoute);
      return;
    }

    setSelectedCategory(categoryOptions[0].value);
  }, [categoryOptions, selectedCategory, products, currentPath]);

  useEffect(() => {
    if (!selectedCategory) {
      localStorage.removeItem(SELECTED_CATEGORY_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SELECTED_CATEGORY_STORAGE_KEY, selectedCategory);
  }, [selectedCategory]);


  // Resolve app route for a given product key
  function getRouteForProduct(product) {
    switch (product) {
      case "tbSIEM":
        return "/siem";
      case "tbUEBA":
        return "/ueba";
      case "tbSOAR":
        return "/soar";
      case "tbNAC":
        return "/nac";
      case "tbIAM":
        return "/iam";
      case "tbPAM":
        return "/pam";
      case "tbVA":
        return "/va";
      // case "tbPatch":
      //   return "/patch";
      case "tbPatchManager":
        return "/tbpatchmanager";
      case "Third Party":
        return "/thirdParty";
      default:
        return null;
    }
  }

  function withNacTokenIfNeeded(route) {
    if (!route || !route.startsWith("/nac")) return route;
    try {
      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("userJWT") ||
        "";
      if (!token) return route;
      const separator = route.includes("?") ? "&" : "?";
      return `${route}${separator}token=${encodeURIComponent(token)}`;
    } catch {
      return route;
    }
  }

  // Map product to display label and icon (image substitute)
  function getProductMeta(product) {
    // Reuse existing icons; swap with images if available later
    switch (product) {
      case "tbSIEM":
        return { label: "tbSIEM", icon: <Shield className="h-3.5 w-3.5" /> };
      case "tbUEBA":
        return { label: "tbUEBA", icon: <Users className="h-3.5 w-3.5" /> };
      case "tbSOAR":
        return { label: "tbSOAR", icon: <Settings className="h-3.5 w-3.5" /> };
      case "tbNAC":
        return { label: "tbNAC", icon: <Users className="h-3.5 w-3.5" /> };
      case "tbIAM":
        return { label: "tbIAM", icon: <Users className="h-3.5 w-3.5" /> };
      case "tbPAM":
        return { label: "tbPAM", icon: <Shield className="h-3.5 w-3.5" /> };
      case "tbVA":
        return {
          label: "tbVA",
          icon: <AlertTriangle className="h-3.5 w-3.5" />,
        };
      // case "tbPatch":
      //   return { label: "tbPatch", icon: <Settings className="h-3.5 w-3.5" /> };
      case "tbPatchManager":
        return { label: "tbPatchManager", icon: <Settings className="h-3.5 w-3.5" /> };
      default:
        return { label: product, icon: <Settings className="h-3.5 w-3.5" /> };
    }
  }

  // Keyboard shortcut for command palette (Ctrl/Cmd + K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
    };

    // const loadProducts = async () => {
    //   const productsData = await parseConfigProducts();
    //   // console.log("productsData in header", productsData);
    //   // console.log("productsData in header", productsData);
    //   setProducts(productsData);
    // };
    // loadProducts();
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Click outside to close products dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        isProductsDropdownOpen &&
        !event.target.closest(".products-dropdown")
      ) {
        setIsProductsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isProductsDropdownOpen]);

  // Click outside to close user dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isUserDropdownOpen && !event.target.closest(".user-dropdown")) {
        setIsUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isUserDropdownOpen]);




  const handleLogout = async () => {
    if (logoutInProgressRef.current || isLoggingOut) return;

    logoutInProgressRef.current = true;
    setIsLoggingOut(true);
    setIsUserDropdownOpen(false);

    try {
      if (onLogout) {
        await onLogout();
      } else {
        await logout();
        await successModal("Success!", "Logged out successfully");

        if (onNavigate) {
          onNavigate("/login");
        }
      }
    } catch (error) {
      console.error("Logout error:", error);

      // Still try to navigate to login even if logout fails
      if (onNavigate) {
        onNavigate("/login");
      }
    } finally {
      logoutInProgressRef.current = false;
      setIsLoggingOut(false);
    }
  };

  const isAdmin = ["cyb.admin", "cyb.super_admin", "admin", "super_admin"].some(
    role =>
      userProfile?.catalog_permissions?.some(
        itm => itm.permission_name === role
      )
  );




  const hasCatalogPermission =
    userProfile?.catalog_permissions?.some(
      (itm) => itm.permission_name === "super_admin"
    );

  const hasRole =
    user?.roles?.includes("super_admin");

  const isSuperAdmin = hasCatalogPermission || hasRole;

  const hasProducts = categoryOptions.length > 0;
  const showProductSelection = !isSuperAdmin && hasProducts;

  console.log("isSuperAdmin", isSuperAdmin, userProfile?.catalog_permissions, user, user?.roles?.includes("super_admin"));

  const renderProductButtons = () =>
    (products?.[selectedCategory] || []).map((product, index) => {
      const route = getRouteForProduct(product);
      const isDisabled = !route;
      const isActive = !isDisabled && currentPath.startsWith(route);
      const baseClasses =
        "px-3 py-1 text-xs rounded-full transition-colors whitespace-nowrap border shrink-0";
      const activeClasses =
        "font-semibold text-white bg-indigo-600 dark:bg-indigo-500 border-indigo-600 dark:border-indigo-500";
      const inactiveClasses =
        "font-medium text-indigo-700 bg-indigo-100 dark:bg-indigo-900/20 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-200 dark:hover:bg-indigo-900/40";
      const disabledClasses =
        "font-medium text-gray-400 bg-gray-100 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700 cursor-not-allowed pointer-events-none";
      const finalClasses = `${baseClasses} ${
        isDisabled ? disabledClasses : isActive ? activeClasses : inactiveClasses
      }`;

      return (
        <button
          key={`${selectedCategory}-${index}`}
          onClick={() => {
            if (!isDisabled && route && onNavigate) onNavigate(route);
          }}
          className={finalClasses}
          disabled={isDisabled}
          title={isDisabled ? "Unavailable" : isActive ? "Current" : "Open"}
          aria-disabled={isDisabled}
          aria-current={isActive ? "page" : undefined}
        >
          <span className="inline-flex items-center gap-2">
            <span>{getProductMeta(product).label}</span>
          </span>
        </button>
      );
    });

  const renderCategorySelect = () => (
    <FormSelect
      value={selectedCategory}
      onChange={(e) => setSelectedCategory(e.target.value)}
      options={categoryOptions}
      size="sm"
      className="font-semibold italic"
      placeholder="Select category"
    />
  );

  return (
    <>
      <header className="bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700 relative z-50 overflow-visible">
        <div className="flex items-center gap-2 rp-header-pad min-w-0">
          <button
            type="button"
            className="rp-mobile-only p-2 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0"
            onClick={onMenuClick}
            aria-label="Open navigation"
            aria-expanded={isMobileNavOpen}
          >
            <Menu className="h-5 w-5" />
          </button>

          {showProductSelection ? (
            <div className="rp-desktop-only items-center gap-2 min-w-0 flex-1">
              <div className="rp-header-category">{renderCategorySelect()}</div>
              <div className="rp-header-products">
                {renderProductButtons()}
              </div>
            </div>
          ) : null}

          <div className="flex items-center space-x-2 ml-auto shrink-0">
            <ThemeToggle />

            {/* Full search (desktop) */}
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="rp-search-full items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-colors group"
              title="Search pages and actions (Ctrl+K)"
            >
              <Search className="h-4 w-4 mr-2 text-gray-700 dark:text-gray-300" />
              <span className="flex-1 text-left">Search...</span>
              <div className="flex items-center space-x-1 text-xs text-gray-700 dark:text-gray-300">
                <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 rounded border border-gray-200 dark:border-gray-600 font-mono">
                  <Command className="h-2.5 w-2.5" />
                </kbd>
                <span>K</span>
              </div>
            </button>

            {/* Icon search (mobile) */}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              className="rp-search-icon p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
              title="Search (Ctrl+K)"
              aria-label="Search"
            >
              <Search className="h-5 w-5" />
            </button>

            <div className="flex  justify-center">
            
                <button className="p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                  <Bell className="h-5 w-5" />
                </button>
              

              {/* External Tool Icon - opens in new tab */}
              {
                showTbWiki && (
                  <button
                    onClick={handleOpenExternalTool}
                    className="p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                    title="Open tbwiki"
                  >
                    <BadgeQuestionMark className="h-5 w-5" />
                  </button>

                )
              }


              {/* License Icon */}
              {/* <button
              onClick={() => setIsLicenseOpen(true)}
              className="relative p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
              title="License information"
            >
              <BadgeCheck className="h-5 w-5" />
              {hasEpsViolation && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-gray-900" />
              )}
            </button> */}
              <button
                onClick={() => setIsLicenseOpen(true)}
                className="p-2 pt-3 pb-0.5 text-gray-400 hover:text-gray-600
             dark:text-gray-300 dark:hover:text-gray-100
             hover:bg-gray-100 dark:hover:bg-gray-800
             rounded-full transition-colors"
                title="License information"
              >
                <span className="relative inline-flex">
                  <BadgeCheck className="h-5 w-5" />

                  {(hasEpsViolation || isExpired) && (
                    <span
                      className="absolute -top-1 -right-1 h-2.5 w-2.5
                   rounded-full bg-red-500
                   ring-2 ring-white dark:ring-gray-900"
                    />
                  )}
                </span>
              </button>
            </div>



            <div className="flex items-center space-x-3 relative user-dropdown">
              <div className="flex items-center space-x-2">
                <div className="relative">
                  <div
                    className="w-8 h-8 bg-blue-600 dark:bg-blue-500 rounded-full flex items-center justify-center cursor-pointer"
                    onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
                    title="User menu"
                  >
                    <User className="h-4 w-4 text-white" />
                  </div>
                  {/* Status indicator */}
                  <div
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-900 ${user?.user_active_status === "inactive"
                      ? "bg-red-500"
                      : "bg-green-500"
                      }`}
                    title={
                      user?.user_active_status === "inactive"
                        ? "Inactive"
                        : "Active"
                    }
                  ></div>
                </div>
                <div className="rp-user-meta">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {user?.username || user?.name || user?.user_name || "User"}
                  </span>
                  <span
                    className={`text-xs font-medium ${user?.user_active_status === "inactive"
                      ? "text-red-600 dark:text-red-400"
                      : "text-green-600 dark:text-green-400"
                      }`}
                  >
                    {user?.user_active_status === "inactive"
                      ? "Inactive"
                      : "Active"}
                  </span>
                </div>
              </div>

              {/* User Dropdown Menu */}
              {isUserDropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-50">
                  <div className="py-2">
                    {(isAdmin || isSuperAdmin) && (
                      <>
                        <button
                          onClick={() => {
                            setIsUserDropdownOpen(false);
                            if (onNavigate) onNavigate("/settings");
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2"
                        >
                          <Users className="h-4 w-4" />
                          <span>User Settings</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTbWiki();
                          }}
                          title="tbWiki requires internet access"
                          className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-2">
                            <BadgeQuestionMark className="h-4 w-4" />
                            <span>tbWiki Config</span>
                          </div>
                          <span
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                              showTbWiki
                                ? "bg-indigo-600"
                                : "bg-gray-300 dark:bg-gray-600"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                showTbWiki ? "translate-x-5" : "translate-x-1"
                              }`}
                            />
                          </span>
                        </button>
                        <div className="my-1 border-t border-gray-200 dark:border-gray-700" />
                      </>
                    )}
                    <button
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="w-full px-4 py-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2 disabled:opacity-60 disabled:cursor-wait"
                    >
                      {isLoggingOut ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <LogOut className="h-4 w-4" />
                      )}
                      <span>{isLoggingOut ? "Logging out…" : "Logout"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {showProductSelection ? (
          <div className="rp-header-mobile-products">
            <div className="w-full min-w-0">{renderCategorySelect()}</div>
            <div className="rp-header-products">
              {renderProductButtons()}
            </div>
          </div>
        ) : null}
      </header>

      {isLoggingOut && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-[1px]"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="flex items-center gap-3 rounded-lg bg-white dark:bg-gray-800 px-5 py-4 shadow-lg border border-gray-200 dark:border-gray-700">
            <Loader2 className="h-5 w-5 animate-spin text-red-600 dark:text-red-400" />
            <span className="text-sm font-medium text-gray-800 dark:text-gray-100">
              Logging out…
            </span>
          </div>
        </div>
      )}

      {/* Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={onNavigate}
        productName={productName}
      />

      {/* License Panel */}
      <LicensePanel
        isOpen={isLicenseOpen}
        onClose={() => setIsLicenseOpen(false)}
        epsData={epsData}
        // maxEps={maxEps}
        setIsBreached={setHasEpsViolation}
        setIsExpired={setIsExpired}
      />
    </>
  );
}
