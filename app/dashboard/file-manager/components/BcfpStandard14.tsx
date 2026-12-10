import {
  House,
  Pencil,
  Trash,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Lock,
  Unlock,
  Square,
  Layers,
  Sun,
} from "lucide-react";
import ImageEditor from "./ImageEditor";
import React, {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
  useEffect,
  useCallback,
} from "react";
import { Order } from "../../orders/page";
import { featureSheetService } from "../file-manager";
import {
  FeatureSheetResponse,
  FeatureSheetPayload,
  TextStyle,
} from "../types/featureSheetTypes";
import "../../../globals.css";
import StyledInput from "./StyledInput";
import FileManagerGallery from "./fileManagerGallery";
import { useFileManagerContext } from "../FileManagerContext";
import SafeZoneWrapper from "./SafeZoneWrapper";
import DraggableBox from "./DraggableBox";
import { DeletedDetailFieldItem } from "./DeletedFieldsPanel";

export interface BcfpStandard14Ref {
  exportToPayload: () => Promise<FeatureSheetPayload>;
  importFromPayload: (payload: FeatureSheetResponse) => void;
}

interface BcfpStandard14Props {
  orderData: Order | null;
  showBleed?: boolean;
  showGuide?: boolean;
}

// ─── BoxIndicator ─────────────────────────────────────────────────────────────
// Canva-style 3.5px colored border indicator for active/hovered image slots
interface BoxIndicatorProps {
  isVisible: boolean;
}

const BoxIndicator: React.FC<BoxIndicatorProps> = ({ isVisible }) => {
  if (!isVisible) return null;

  return (
    <div
      data-html2canvas-ignore="true"
      className="absolute inset-0 border-[3.5px] border-[#8B3DFF] pointer-events-none z-30 transition-all duration-100"
      style={{
        boxShadow:
          "0 0 0 1.5px rgba(255, 255, 255, 0.9), 0 0 8px rgba(139, 61, 255, 0.4)",
      }}
    />
  );
};
// ──────────────────────────────────────────────────────────────────────────────

const BcfpStandard14 = forwardRef<BcfpStandard14Ref, BcfpStandard14Props>(
  ({ orderData, showBleed: propShowBleed, showGuide: propShowGuide }, ref) => {
    const {
      formData,
      updateFormData,
      setRestoreDetailFieldHandler,
      setRestoreAllDetailFieldsHandler,
    } = useFileManagerContext();

    // ── 1. Deletion & Restoration State ──────────────────────────────────────
    const [deletedDetailFields, setDeletedDetailFields] = useState<any[]>(
      formData?.deletedDetailFields || [],
    );
    const [addressHash, setAddressHash] = useState("#");
    const [deletedStandardFieldIds, setDeletedStandardFieldIds] = useState<
      string[]
    >(formData?.deletedStandardFieldIds || []);

    const isFieldDeleted = (id: string) => deletedStandardFieldIds.includes(id);

    const removeStandardField = (
      id: string,
      title: string,
      value: string,
      section: string,
      style?: TextStyle,
    ) => {
      setDeletedStandardFieldIds((prevStandard) => {
        if (prevStandard.includes(id)) return prevStandard;
        const newDeletedStandard = [...prevStandard, id];
        const deletedItem: DeletedDetailFieldItem = {
          id,
          title,
          value: value || "",
          section,
          style,
          deletedAt: Date.now(),
        };
        setDeletedDetailFields((prevDetail) => {
          const newDeletedDetail = [
            ...prevDetail.filter((f) => f.id !== id),
            deletedItem,
          ];
          updateFormData({
            deletedStandardFieldIds: newDeletedStandard,
            deletedDetailFields: newDeletedDetail,
          });
          return newDeletedDetail;
        });
        return newDeletedStandard;
      });
    };

    const restoreDetailField = useCallback(
      (id: string) => {
        setDeletedStandardFieldIds((prevStandard) => {
          const updatedStandard = prevStandard.filter((fId) => fId !== id);
          setDeletedDetailFields((prevDetail) => {
            const updatedDeleted = prevDetail.filter((f) => f.id !== id);
            updateFormData({
              deletedStandardFieldIds: updatedStandard,
              deletedDetailFields: updatedDeleted,
            });
            return updatedDeleted;
          });
          return updatedStandard;
        });
      },
      [updateFormData],
    );

    const restoreAllDetailFields = useCallback(() => {
      setDeletedStandardFieldIds([]);
      setDeletedDetailFields([]);
      updateFormData({ deletedStandardFieldIds: [], deletedDetailFields: [] });
    }, [updateFormData]);

    // Register restoration handlers with context
    useEffect(() => {
      if (setRestoreDetailFieldHandler)
        setRestoreDetailFieldHandler(() => restoreDetailField);
      if (setRestoreAllDetailFieldsHandler)
        setRestoreAllDetailFieldsHandler(() => restoreAllDetailFields);
      return () => {
        if (setRestoreDetailFieldHandler) setRestoreDetailFieldHandler(null);
        if (setRestoreAllDetailFieldsHandler)
          setRestoreAllDetailFieldsHandler(null);
      };
    }, [
      restoreDetailField,
      restoreAllDetailFields,
      setRestoreDetailFieldHandler,
      setRestoreAllDetailFieldsHandler,
    ]);

    // ── 2. Text Fields & Editable Labels ──────────────────────────────────────
    const [byLawRestrictions, setByLawRestrictions] = useState("");
    const [maintFees, setMaintFees] = useState("");
    const [maintFeesInclude, setMaintFeesInclude] = useState("");
    const [featuresIncluded, setFeaturesIncluded] = useState("");
    const [siteInfluences, setSiteInfluences] = useState("");
    const [amenities, setAmenities] = useState("");
    const [view, setView] = useState("");
    const [headline, setHeadline] = useState("ON TOP OF IT ALL!");
    const [subheadline, setSubheadline] = useState(
      "BEAUTIFUL SUB-PENTHOUSE IN THE WELL APPOINTED CENTRO BUILDING.",
    );
    const [description, setDescription] = useState("");
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [propertyName, setPropertyName] = useState("");
    const [amount, setAmount] = useState("");
    const [number, setNumber] = useState("");
    const [addressCode, setAddressCode] = useState("");
    const [roadName, setRoadName] = useState("");
    const [cityLine, setCityLine] = useState("");
    const [bedroom, setBedroom] = useState("");
    const [bathroom, setBathroom] = useState("");
    const [sqft, setSqft] = useState("");
    const [builtYear, setBuiltYear] = useState("");

    // Editable Labels
    const [contactLabel, setContactLabel] = useState("CONTACT:");
    const [phoneLabel, setPhoneLabel] = useState("Phone:");
    const [emailLabel, setEmailLabel] = useState("Email:");
    const [bedroomLabel, setBedroomLabel] = useState("BEDROOM |");
    const [bathroomLabel, setBathroomLabel] = useState("BATHROOM |");
    const [sqftLabel, setSqftLabel] = useState("SQ FT |");
    const [builtYearLabel, setBuiltYearLabel] = useState("BUILT IN");
    const [roadLabelBefore, setRoadLabelBefore] = useState("");
    const [roadLabelAfter, setRoadLabelAfter] = useState("");
    const [byLawLabel, setByLawLabel] = useState("BY-LAW RESTRICTIONS:");
    const [maintFeesLabel, setMaintFeesLabel] = useState("MAINT. FEES:");
    const [maintFeesIncludeLabel, setMaintFeesIncludeLabel] = useState(
      "MAINT. FEES INCLUDE:",
    );
    const [featuresIncludedLabel, setFeaturesIncludedLabel] =
      useState("FEATURES INCLUDED:");
    const [siteInfluencesLabel, setSiteInfluencesLabel] =
      useState("SITE INFLUENCES:");
    const [amenitiesLabel, setAmenitiesLabel] = useState("AMENITIES:");
    const [viewLabel, setViewLabel] = useState("VIEW:");
    const [disclaimerText, setDisclaimerText] = useState(
      "All information deemed reliable but not guaranteed and should be independently verified. All properties are subject to prior sale, change or withdrawal. Neither listing broker(s) nor BC Floor Plans shall be responsible for any typographical errors, misinformation, misprints and shall be held totally harmless.",
    );

    // ── 3. Bleed & Guide ──────────────────────────────────────────────────────
    const [showBleedState] = useState(true);
    const [showGuideState] = useState(true);
    const showBleed =
      propShowBleed !== undefined ? propShowBleed : showBleedState;
    const showGuide =
      propShowGuide !== undefined ? propShowGuide : showGuideState;

    // ── 4. Styles, Positions & Locks ──────────────────────────────────────────
    const [fieldStyles, setFieldStyles] = useState<Record<string, TextStyle>>(
      {},
    );
    const updateFieldStyle = (field: string, style: TextStyle) =>
      setFieldStyles((prev) => ({ ...prev, [field]: style }));

    const [fieldPositions, setFieldPositions] = useState<
      Record<string, { x: number; y: number }>
    >({});
    const updateFieldPosition = (id: string, pos: { x: number; y: number }) => {
      setFieldPositions((prev) => ({ ...prev, [id]: pos }));
    };

    const [lockedSections, setLockedSections] = useState<
      Record<string, boolean>
    >({
      contact: false,
      disclaimer: false,
      address: false,
      specs: false,
      headlineDesc: false,
      details: false,
    });
    const toggleSectionLock = (section: string) => {
      setLockedSections((prev) => ({ ...prev, [section]: !prev[section] }));
    };

    // ── 5. Image States (16 Slots) ────────────────────────────────────────────
    const [images, setImages] = useState({
      image1: null as string | null,
      image2: null as string | null,
      image3: null as string | null,
      image4: null as string | null,
      image5: null as string | null,
      image6: null as string | null,
      image7: null as string | null,
      image8: null as string | null,
      image9: null as string | null,
      image10: null as string | null,
      image11: null as string | null,
      image12: null as string | null,
      image13: null as string | null,
      image14: null as string | null,
      image15: null as string | null,
      image16: null as string | null,
    });

    const [processingSlots, setProcessingSlots] = useState<
      Record<string, boolean>
    >({});
    const [deletedImageSlots, setDeletedImageSlots] = useState<string[]>([]);

    // Image toolbar settings for logo slots: showBorder, showWhiteBg, showShadow
    const [imageSettings, setImageSettings] = useState<
      Record<
        string,
        {
          showBorder: boolean;
          showWhiteBg: boolean;
          showShadow: boolean;
        }
      >
    >({
      image2: { showBorder: true, showWhiteBg: true, showShadow: true },
      image8: { showBorder: true, showWhiteBg: true, showShadow: true },
    });

    const toggleImageSetting = (
      key: keyof typeof images,
      setting: "showBorder" | "showWhiteBg" | "showShadow",
    ) => {
      setImageSettings((prev) => {
        const current = prev[key] || {
          showBorder: true,
          showWhiteBg: true,
          showShadow: true,
        };
        return {
          ...prev,
          [key]: {
            ...current,
            [setting]: !current[setting],
          },
        };
      });
    };

    const [scale, setScale] = useState({
      image1: 1,
      image2: 1,
      image3: 1,
      image4: 1,
      image5: 1,
      image6: 1,
      image7: 1,
      image8: 1,
      image9: 1,
      image10: 1,
      image11: 1,
      image12: 1,
      image13: 1,
      image14: 1,
      image15: 1,
      image16: 1,
    });

    const [position, setPosition] = useState({
      image1: { x: 0, y: 0 },
      image2: { x: 0, y: 0 },
      image3: { x: 0, y: 0 },
      image4: { x: 0, y: 0 },
      image5: { x: 0, y: 0 },
      image6: { x: 0, y: 0 },
      image7: { x: 0, y: 0 },
      image8: { x: 0, y: 0 },
      image9: { x: 0, y: 0 },
      image10: { x: 0, y: 0 },
      image11: { x: 0, y: 0 },
      image12: { x: 0, y: 0 },
      image13: { x: 0, y: 0 },
      image14: { x: 0, y: 0 },
      image15: { x: 0, y: 0 },
      image16: { x: 0, y: 0 },
    });

    const [rotation, setRotation] = useState({
      image1: 0,
      image2: 0,
      image3: 0,
      image4: 0,
      image5: 0,
      image6: 0,
      image7: 0,
      image8: 0,
      image9: 0,
      image10: 0,
      image11: 0,
      image12: 0,
      image13: 0,
      image14: 0,
      image15: 0,
      image16: 0,
    });

    const [dragging, setDragging] = useState({
      image1: false,
      image2: false,
      image3: false,
      image4: false,
      image5: false,
      image6: false,
      image7: false,
      image8: false,
      image9: false,
      image10: false,
      image11: false,
      image12: false,
      image13: false,
      image14: false,
      image15: false,
      image16: false,
    });

    const lastPosition = useRef({
      image1: { x: 0, y: 0 },
      image2: { x: 0, y: 0 },
      image3: { x: 0, y: 0 },
      image4: { x: 0, y: 0 },
      image5: { x: 0, y: 0 },
      image6: { x: 0, y: 0 },
      image7: { x: 0, y: 0 },
      image8: { x: 0, y: 0 },
      image9: { x: 0, y: 0 },
      image10: { x: 0, y: 0 },
      image11: { x: 0, y: 0 },
      image12: { x: 0, y: 0 },
      image13: { x: 0, y: 0 },
      image14: { x: 0, y: 0 },
      image15: { x: 0, y: 0 },
      image16: { x: 0, y: 0 },
    });

    // ── 6. Modals & Slot Selection ────────────────────────────────────────────
    const [currentImageSlot, setCurrentImageSlot] = useState<string | null>(
      null,
    );
    const [showGallery, setShowGallery] = useState(false);
    const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);
    const [activeSlot, setActiveSlot] = useState<string | null>(null);

    const isSlotActive = (key: string) =>
      hoveredSlot === key ||
      activeSlot === key ||
      Boolean(dragging[key as keyof typeof dragging]);

    // Click outside clears activeSlot
    useEffect(() => {
      const handleClickOutside = (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (!target.closest('[data-image-slot="true"]')) {
          setActiveSlot(null);
        }
      };
      window.addEventListener("mousedown", handleClickOutside);
      return () => window.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // ── 7. Image Input Refs ───────────────────────────────────────────────────
    const fileInputRef1 = useRef<HTMLInputElement | null>(null);
    const fileInputRef2 = useRef<HTMLInputElement | null>(null);
    const fileInputRef3 = useRef<HTMLInputElement | null>(null);
    const fileInputRef4 = useRef<HTMLInputElement | null>(null);
    const fileInputRef5 = useRef<HTMLInputElement | null>(null);
    const fileInputRef6 = useRef<HTMLInputElement | null>(null);
    const fileInputRef7 = useRef<HTMLInputElement | null>(null);
    const fileInputRef8 = useRef<HTMLInputElement | null>(null);
    const fileInputRef9 = useRef<HTMLInputElement | null>(null);
    const fileInputRef10 = useRef<HTMLInputElement | null>(null);
    const fileInputRef11 = useRef<HTMLInputElement | null>(null);
    const fileInputRef12 = useRef<HTMLInputElement | null>(null);
    const fileInputRef13 = useRef<HTMLInputElement | null>(null);
    const fileInputRef14 = useRef<HTMLInputElement | null>(null);
    const fileInputRef15 = useRef<HTMLInputElement | null>(null);
    const fileInputRef16 = useRef<HTMLInputElement | null>(null);

    const fileInputRefs: Record<
      string,
      React.RefObject<HTMLInputElement | null>
    > = {
      image1: fileInputRef1,
      image2: fileInputRef2,
      image3: fileInputRef3,
      image4: fileInputRef4,
      image5: fileInputRef5,
      image6: fileInputRef6,
      image7: fileInputRef7,
      image8: fileInputRef8,
      image9: fileInputRef9,
      image10: fileInputRef10,
      image11: fileInputRef11,
      image12: fileInputRef12,
      image13: fileInputRef13,
      image14: fileInputRef14,
      image15: fileInputRef15,
      image16: fileInputRef16,
    };

    // Auto-populate from orderData and context formData
    useEffect(() => {
      let resolvedAgentLogo: string | null = null;
      if (orderData) {
        const prop = orderData.property;
        const agent = orderData.agent;

        if (prop) {
          if (prop.listing_price) setAmount(prop.listing_price.toString());
          if (prop.bedrooms) setBedroom(prop.bedrooms.toString());
          if (prop.bathrooms) setBathroom(prop.bathrooms.toString());
          if (prop.square_footage) setSqft(prop.square_footage.toString());
          if (prop.year_constructed)
            setBuiltYear(prop.year_constructed.toString());
          if (prop.description) setDescription(prop.description);

          let suiteVal = (prop.suite || "").toString().trim();
          let rawAddress = (
            prop.address ||
            (orderData as any).property_address ||
            ""
          ).trim();
          if (rawAddress.includes(",")) {
            rawAddress = rawAddress.split(",")[0].trim();
          }

          const suiteMatch =
            rawAddress.match(
              /^(?:#\s*|suite\s*|unit\s*)?(\d+[A-Za-z]?)\s*[-–—]\s*(.*)$/i,
            ) ||
            rawAddress.match(
              /^(?:#\s*|suite\s+|unit\s+)(\d+[A-Za-z]?)[,\s]+(.*)$/i,
            );
          if (suiteMatch) {
            if (!suiteVal) suiteVal = suiteMatch[1];
            rawAddress = suiteMatch[2].trim();
          }

          const twoNumMatch = rawAddress.match(
            /^(\d+[A-Za-z]?)\s+(\d+(?:st|nd|rd|th|[A-Za-z])?)\s+(.+)$/i,
          );
          const oneNumMatch = rawAddress.match(/^(\d+[A-Za-z]?)\s+(.+)$/);

          if (twoNumMatch) {
            setAddressCode(twoNumMatch[1]);
            setRoadLabelBefore(twoNumMatch[2]);
            setRoadLabelAfter(twoNumMatch[3]);
          } else if (oneNumMatch) {
            setAddressCode(prop.mls_number ? String(prop.mls_number) : "");
            setRoadLabelBefore(oneNumMatch[1]);
            setRoadLabelAfter(oneNumMatch[2]);
          } else {
            setAddressCode(prop.mls_number ? String(prop.mls_number) : "");
            setRoadLabelBefore("");
            setRoadLabelAfter(rawAddress);
          }

          if (!suiteVal || suiteVal === "0") {
            setRoadName("");
          } else {
            setRoadName(suiteVal);
          }

          setDeletedStandardFieldIds((prev) =>
            prev.filter(
              (id) =>
                id !== "addressCode" &&
                id !== "roadLabelBefore" &&
                id !== "roadName" &&
                id !== "roadLabelAfter",
            ),
          );

          const IGNORED_COUNTRY = /^(CA|Canada)$/i;
          const subArea = ((prop as any).sub_area || "").trim();
          const city = (prop.city || "").trim();
          const province = (prop.province || "").trim();
          const postalCode = (prop.postal_code || "").trim();
          const country = ((prop as any).country || "").trim();

          const locationParts: string[] = [];
          if (subArea) locationParts.push(subArea);
          if (city) locationParts.push(city);

          let provincePostal = "";
          const provinceClean = IGNORED_COUNTRY.test(province) ? "" : province;
          if (provinceClean && postalCode)
            provincePostal = `${provinceClean} ${postalCode}`;
          else if (provinceClean) provincePostal = provinceClean;
          else if (postalCode) provincePostal = postalCode;

          if (provincePostal) locationParts.push(provincePostal);
          if (country && !IGNORED_COUNTRY.test(country))
            locationParts.push(country);
          if (locationParts.length > 0) setCityLine(locationParts.join(", "));
        }

        if (agent) {
          if (agent.first_name || agent.last_name)
            setFullName(
              `${agent.first_name || ""} ${agent.last_name || ""}`.trim(),
            );
          if (agent.email) setEmail(agent.email);
          if (agent.company_name) setPropertyName(agent.company_name);
          if (agent.primary_phone) setNumber(agent.primary_phone);
        }

        const rawAgentLogo =
          (agent as any)?.company_logo_url ||
          (agent as any)?.company_logo ||
          (agent as any)?.logo_url ||
          (agent as any)?.logo ||
          (orderData as any)?.property?.realtor_logo ||
          (orderData as any)?.realtor_logo ||
          (orderData as any)?.organization?.company_logo_url ||
          (orderData as any)?.organization?.logo_url ||
          (orderData as any)?.organization?.company_logos_urls?.[0] ||
          (agent as any)?.avatar_url ||
          null;
        const agentLogo =
          typeof rawAgentLogo === "string"
            ? rawAgentLogo
            : typeof rawAgentLogo?.url === "string"
              ? rawAgentLogo.url
              : null;
        resolvedAgentLogo = agentLogo;
        if (agentLogo) {
          setImages((prev) => ({
            ...prev,
            image2: prev.image2 || agentLogo,
            image8: prev.image8 || agentLogo,
          }));
        }
      }

      if (formData) {
        const s = (val: any) =>
          typeof val === "string" ? val : val?.value || "";
        if (formData.byLawRestrictions)
          setByLawRestrictions(s(formData.byLawRestrictions));
        if ((formData as any).addressHash !== undefined)
          setAddressHash(s((formData as any).addressHash));
        if (
          (formData as any).roadLabelBefore &&
          s((formData as any).roadLabelBefore).toLowerCase() !== "number"
        )
          setRoadLabelBefore(s((formData as any).roadLabelBefore));
        if (
          (formData as any).roadLabelAfter &&
          s((formData as any).roadLabelAfter).toLowerCase() !== "road"
        )
          setRoadLabelAfter(s((formData as any).roadLabelAfter));
        if (formData.maintenanceFees) setMaintFees(s(formData.maintenanceFees));
        if (formData.maintenanceFeesInclude)
          setMaintFeesInclude(s(formData.maintenanceFeesInclude));
        if (formData.featuresIncluded)
          setFeaturesIncluded(s(formData.featuresIncluded));
        if (formData.siteInfluences)
          setSiteInfluences(s(formData.siteInfluences));
        if (formData.amenities) setAmenities(s(formData.amenities));
        if (formData.view) setView(s(formData.view));
        if (formData.headline) setHeadline(s(formData.headline));
        if ((formData as any)?.subheadline || formData.subtitle)
          setSubheadline(
            s((formData as any)?.subheadline || formData.subtitle),
          );
        if (formData.description) setDescription(s(formData.description));
        if (formData.fullName) setFullName(s(formData.fullName));
        if (formData.email) setEmail(s(formData.email));
        if (formData.propertyName) setPropertyName(s(formData.propertyName));
        if (formData.amount) setAmount(s(formData.amount));
        if (formData.number) setNumber(s(formData.number));
        if (formData.addressCode) setAddressCode(s(formData.addressCode));
        if (formData.roadName) setRoadName(s(formData.roadName));
        if (formData.cityLine) setCityLine(s(formData.cityLine));
        if (formData.bedroom) setBedroom(s(formData.bedroom));
        if (formData.bathroom) setBathroom(s(formData.bathroom));
        if (formData.sqft) setSqft(s(formData.sqft));
        if (formData.builtYear) setBuiltYear(s(formData.builtYear));

        if (formData.images) {
          const loadedImages = formData.images as typeof images;
          const deletedSet = new Set<string>(
            (formData as any).deletedImageSlots || deletedImageSlots || [],
          );
          setImages((prev) => {
            const next = { ...prev };
            (Object.keys(loadedImages) as Array<keyof typeof images>).forEach(
              (k) => {
                if (loadedImages[k]) {
                  next[k] = loadedImages[k];
                }
              },
            );
            if (!deletedSet.has("image2") && !next.image2 && resolvedAgentLogo) {
              next.image2 = resolvedAgentLogo;
            }
            if (!deletedSet.has("image8") && !next.image8 && resolvedAgentLogo) {
              next.image8 = resolvedAgentLogo;
            }
            return next;
          });
        }
        if (formData.imageScales) {
          setScale((prev) => ({
            ...prev,
            ...(formData.imageScales as typeof scale),
          }));
        }
        if (formData.imagePositions) {
          setPosition((prev) => ({
            ...prev,
            ...(formData.imagePositions as typeof position),
          }));
        }
        if (formData.imageRotations) {
          setRotation((prev) => ({
            ...prev,
            ...(formData.imageRotations as typeof rotation),
          }));
        }
        if (formData.fieldPositions) {
          setFieldPositions(formData.fieldPositions);
        }
        if (formData.fieldStyles) {
          setFieldStyles(formData.fieldStyles as Record<string, TextStyle>);
        }
        if (formData.deletedDetailFields) {
          setDeletedDetailFields(formData.deletedDetailFields);
        }
        if (formData.deletedStandardFieldIds) {
          setDeletedStandardFieldIds(formData.deletedStandardFieldIds);
        }
        if ((formData as any).deletedImageSlots) {
          setDeletedImageSlots((formData as any).deletedImageSlots);
        }
        if ((formData as any).processingSlots) {
          setProcessingSlots((formData as any).processingSlots);
        }
        if ((formData as any).imageSettings) {
          setImageSettings((prev) => ({
            ...prev,
            ...((formData as any).imageSettings as typeof imageSettings),
          }));
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orderData]);

    // Update context when local state changes
    useEffect(() => {
      updateFormData({
        deletedStandardFieldIds,
        deletedDetailFields,
        byLawRestrictions,
        maintenanceFees: maintFees,
        maintenanceFeesInclude: maintFeesInclude,
        featuresIncluded,
        siteInfluences,
        amenities,
        view,
        headline,
        subtitle: subheadline,
        description,
        fullName,
        email,
        propertyName,
        amount,
        number,
        addressCode,
        roadName,
        addressHash,
        roadLabelBefore,
        roadLabelAfter,
        cityLine,
        bedroom,
        bathroom,
        sqft,
        builtYear,
        images,
        deletedImageSlots,
        processingSlots,
        imageSettings,
        imageScales: scale,
        imagePositions: position,
        imageRotations: rotation,
        fieldPositions,
        fieldStyles,
      } as any);
    }, [
      deletedStandardFieldIds,
      deletedDetailFields,
      byLawRestrictions,
      maintFees,
      maintFeesInclude,
      featuresIncluded,
      siteInfluences,
      amenities,
      view,
      headline,
      subheadline,
      description,
      fullName,
      email,
      propertyName,
      amount,
      number,
      addressCode,
      roadName,
      addressHash,
      roadLabelBefore,
      roadLabelAfter,
      cityLine,
      bedroom,
      bathroom,
      sqft,
      builtYear,
      images,
      deletedImageSlots,
      processingSlots,
      imageSettings,
      scale,
      position,
      rotation,
      fieldPositions,
      fieldStyles,
      updateFormData,
    ]);

    // Expose export/import methods via ref
    useImperativeHandle(ref, () => ({
      exportToPayload: async (): Promise<FeatureSheetPayload> => {
        const payload = await featureSheetService.buildPayload({
          orderUuid: orderData?.uuid || "",
          templateKey: "BCFPStandard14",
          uploadedBy: "admin",
          type: "template",
          primaryColor: "#3A8D3D",
          offeredAtPrice: {
            value: amount,
            style: Object.assign(
              {
                fontSize: "32px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "center" as const,
              },
              fieldStyles.amount,
            ),
          },
          realtorName: {
            value: fullName,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#B3B394",
                textAlign: "left" as const,
              },
              fieldStyles.fullName,
            ),
          },
          emailLink: {
            value: email,
            style: Object.assign(
              {
                fontSize: "10px",
                fontWeight: "300",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.email,
            ),
          },
          companyName: {
            value: propertyName,
            style: Object.assign(
              {
                fontSize: "11px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.propertyName,
            ),
          },
          propertyNotesTitle: {
            value: roadName,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "Arial, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.roadName,
            ),
          },
          propertyNotesDescription: {
            value: description,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.description,
            ),
          },
          expandedDetail1Title: {
            value: byLawLabel || "BY-LAW RESTRICTIONS:",
            style: Object.assign(
              {
                fontSize: "14px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#B3B394",
                textAlign: "left" as const,
              },
              fieldStyles.byLawLabel,
            ),
          },
          expandedDetail1Description: {
            value: byLawRestrictions,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.byLawRestrictions,
            ),
          },
          expandedDetail2Title: {
            value: maintFeesLabel || "MAINT. FEES:",
            style: Object.assign(
              {
                fontSize: "14px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#B3B394",
                textAlign: "left" as const,
              },
              fieldStyles.maintFeesLabel,
            ),
          },
          expandedDetail2Description: {
            value: maintFees,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.maintFees,
            ),
          },
          expandedDetail3Title: {
            value: maintFeesIncludeLabel || "MAINT. FEES INCLUDE:",
            style: Object.assign(
              {
                fontSize: "14px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#B3B394",
                textAlign: "left" as const,
              },
              fieldStyles.maintFeesIncludeLabel,
            ),
          },
          expandedDetail3Description: {
            value: maintFeesInclude,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.maintFeesInclude,
            ),
          },
          expandedDetail4Title: {
            value: featuresIncludedLabel || "FEATURES INCLUDED:",
            style: Object.assign(
              {
                fontSize: "14px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#B3B394",
                textAlign: "left" as const,
              },
              fieldStyles.featuresIncludedLabel,
            ),
          },
          expandedDetail4Description: {
            value: featuresIncluded,
            style: Object.assign(
              {
                fontSize: "12px",
                fontWeight: "400",
                fontFamily: "GothicRegular, sans-serif",
                color: "#ffffff",
                textAlign: "left" as const,
              },
              fieldStyles.featuresIncluded,
            ),
          },
          keyHighlightLabel: siteInfluencesLabel || "SITE INFLUENCES:",
          keyHighlights: siteInfluences
            ? siteInfluences.split("\n").filter(Boolean)
            : [],
          otherDetails: {
            headline: {
              value: headline,
              style: fieldStyles.headline || ({} as TextStyle),
            },
            subheadline: {
              value: subheadline,
              style: fieldStyles.subheadline || ({} as TextStyle),
            },
            amenities: {
              value: amenities,
              style: fieldStyles.amenities || ({} as TextStyle),
            },
            view: {
              value: view,
              style: fieldStyles.view || ({} as TextStyle),
            },
            bedroom: {
              value: bedroom,
              style: fieldStyles.bedroom || ({} as TextStyle),
            },
            bathroom: {
              value: bathroom,
              style: fieldStyles.bathroom || ({} as TextStyle),
            },
            sqft: {
              value: sqft,
              style: fieldStyles.sqft || ({} as TextStyle),
            },
            builtYear: {
              value: builtYear,
              style: fieldStyles.builtYear || ({} as TextStyle),
            },
            number: {
              value: number,
              style: fieldStyles.number || ({} as TextStyle),
            },
            addressCode: {
              value: addressCode,
              style: fieldStyles.addressCode || ({} as TextStyle),
            },
            addressHash: {
              value: addressHash,
              style: fieldStyles.addressHash || ({} as TextStyle),
            },
            cityLine: {
              value: cityLine,
              style: fieldStyles.cityLine || ({} as TextStyle),
            },
            contactLabel: {
              value: contactLabel,
              style: fieldStyles.contactLabel || ({} as TextStyle),
            },
            phoneLabel: {
              value: phoneLabel,
              style: fieldStyles.phoneLabel || ({} as TextStyle),
            },
            emailLabel: {
              value: emailLabel,
              style: fieldStyles.emailLabel || ({} as TextStyle),
            },
            bedroomLabel: {
              value: bedroomLabel,
              style: fieldStyles.bedroomLabel || ({} as TextStyle),
            },
            bathroomLabel: {
              value: bathroomLabel,
              style: fieldStyles.bathroomLabel || ({} as TextStyle),
            },
            sqftLabel: {
              value: sqftLabel,
              style: fieldStyles.sqftLabel || ({} as TextStyle),
            },
            builtYearLabel: {
              value: builtYearLabel,
              style: fieldStyles.builtYearLabel || ({} as TextStyle),
            },
            roadLabelBefore: {
              value: roadLabelBefore,
              style: fieldStyles.roadLabelBefore || ({} as TextStyle),
            },
            roadLabelAfter: {
              value: roadLabelAfter,
              style: fieldStyles.roadLabelAfter || ({} as TextStyle),
            },
            byLawLabel: {
              value: byLawLabel,
              style: fieldStyles.byLawLabel || ({} as TextStyle),
            },
            maintFeesLabel: {
              value: maintFeesLabel,
              style: fieldStyles.maintFeesLabel || ({} as TextStyle),
            },
            maintFeesIncludeLabel: {
              value: maintFeesIncludeLabel,
              style: fieldStyles.maintFeesIncludeLabel || ({} as TextStyle),
            },
            featuresIncludedLabel: {
              value: featuresIncludedLabel,
              style: fieldStyles.featuresIncludedLabel || ({} as TextStyle),
            },
            siteInfluencesLabel: {
              value: siteInfluencesLabel,
              style: fieldStyles.siteInfluencesLabel || ({} as TextStyle),
            },
            amenitiesLabel: {
              value: amenitiesLabel,
              style: fieldStyles.amenitiesLabel || ({} as TextStyle),
            },
            viewLabel: {
              value: viewLabel,
              style: fieldStyles.viewLabel || ({} as TextStyle),
            },
            disclaimerText: {
              value: disclaimerText,
              style: fieldStyles.disclaimerText || ({} as TextStyle),
            },
            fieldPositions,
            fieldStyles,
            _deletedDetailFields: deletedDetailFields,
            _deletedStandardFieldIds: deletedStandardFieldIds,
            processingSlots,
            deletedImageSlots,
            imageSettings,
          },
          images,
          deletedImageSlots,
          imageScales: scale,
          imagePositions: position,
          imageRotations: rotation,
          fieldPositions,
          fieldStyles,
        });
        payload.fieldPositions = fieldPositions;
        payload.fieldStyles = fieldStyles;
        (payload as any).deletedImageSlots = deletedImageSlots;
        if (payload.content) {
          (payload.content as any).deletedImageSlots = deletedImageSlots;
          (payload.content as any).processingSlots = processingSlots;
          (payload.content as any).fieldStyles = fieldStyles;
          (payload.content as any).fieldPositions = fieldPositions;
          if ((payload.content as any).otherDetails) {
            (payload.content as any).otherDetails.fieldStyles = fieldStyles;
            (payload.content as any).otherDetails.fieldPositions =
              fieldPositions;
          }
        }
        return payload;
      },
      importFromPayload: (payload: FeatureSheetResponse) => {
        const state = featureSheetService.parsePayloadToState(payload);
        const s = (val: any) =>
          typeof val === "string" ? val : val?.value || "";

        if (state.offeredAtPrice) setAmount(s(state.offeredAtPrice));
        if (state.realtorName) setFullName(s(state.realtorName));
        if (state.emailLink) setEmail(s(state.emailLink));
        if (state.companyName) setPropertyName(s(state.companyName));
        if (state.propertyNotesTitle) setRoadName(s(state.propertyNotesTitle));
        if (state.propertyNotesDescription)
          setDescription(s(state.propertyNotesDescription));

        if (state.expandedDetail1Description)
          setByLawRestrictions(s(state.expandedDetail1Description));
        if (state.expandedDetail2Description)
          setMaintFees(s(state.expandedDetail2Description));
        if (state.expandedDetail3Description)
          setMaintFeesInclude(s(state.expandedDetail3Description));
        if (state.expandedDetail4Description)
          setFeaturesIncluded(s(state.expandedDetail4Description));

        if (state.keyHighlights)
          setSiteInfluences(state.keyHighlights.join("\n"));

        const rawOtherDetails =
          (payload.content?.otherDetails as Record<string, any>) || {};

        if (
          rawOtherDetails._deletedDetailFields &&
          Array.isArray(rawOtherDetails._deletedDetailFields)
        ) {
          setDeletedDetailFields(
            rawOtherDetails._deletedDetailFields as DeletedDetailFieldItem[],
          );
        }

        if (
          rawOtherDetails._deletedStandardFieldIds &&
          Array.isArray(rawOtherDetails._deletedStandardFieldIds)
        ) {
          setDeletedStandardFieldIds(
            rawOtherDetails._deletedStandardFieldIds as string[],
          );
        }

        if (state.otherDetails) {
          const details = state.otherDetails as Record<string, unknown>;
          if (details.headline) setHeadline(s(details.headline));
          if (details.addressHash !== undefined)
            setAddressHash(s(details.addressHash));
          if (details.subheadline) setSubheadline(s(details.subheadline));
          if (details.amenities) setAmenities(s(details.amenities));
          if (details.view) setView(s(details.view));
          if (details.bedroom) setBedroom(s(details.bedroom));
          if (details.bathroom) setBathroom(s(details.bathroom));
          if (details.sqft) setSqft(s(details.sqft));
          if (details.builtYear) setBuiltYear(s(details.builtYear));
          if (details.number) setNumber(s(details.number));
          if (details.addressCode) setAddressCode(s(details.addressCode));
          if (details.cityLine) setCityLine(s(details.cityLine));

          if (details.contactLabel) setContactLabel(s(details.contactLabel));
          if (details.phoneLabel) setPhoneLabel(s(details.phoneLabel));
          if (details.emailLabel) setEmailLabel(s(details.emailLabel));
          if (details.bedroomLabel) setBedroomLabel(s(details.bedroomLabel));
          if (details.bathroomLabel) setBathroomLabel(s(details.bathroomLabel));
          if (details.sqftLabel) setSqftLabel(s(details.sqftLabel));
          if (details.builtYearLabel)
            setBuiltYearLabel(s(details.builtYearLabel));
          if (
            details.roadLabelBefore &&
            s(details.roadLabelBefore).toLowerCase() !== "number"
          )
            setRoadLabelBefore(s(details.roadLabelBefore));
          if (
            details.roadLabelAfter &&
            s(details.roadLabelAfter).toLowerCase() !== "road"
          )
            setRoadLabelAfter(s(details.roadLabelAfter));
          if (details.byLawLabel) setByLawLabel(s(details.byLawLabel));
          if (details.maintFeesLabel)
            setMaintFeesLabel(s(details.maintFeesLabel));
          if (details.maintFeesIncludeLabel)
            setMaintFeesIncludeLabel(s(details.maintFeesIncludeLabel));
          if (details.featuresIncludedLabel)
            setFeaturesIncludedLabel(s(details.featuresIncludedLabel));
          if (details.siteInfluencesLabel)
            setSiteInfluencesLabel(s(details.siteInfluencesLabel));
          if (details.amenitiesLabel)
            setAmenitiesLabel(s(details.amenitiesLabel));
          if (details.viewLabel) setViewLabel(s(details.viewLabel));
          if (details.disclaimerText)
            setDisclaimerText(s(details.disclaimerText));

          if (details.fieldPositions) {
            setFieldPositions(
              details.fieldPositions as Record<
                string,
                { x: number; y: number }
              >,
            );
          }
        }

        const rawStyles =
          (payload.content?.fieldStyles as unknown as Record<
            string,
            TextStyle
          >) || {};
        const styles: Record<string, TextStyle> = { ...rawStyles };
        const c = payload.content as Record<string, any> | undefined;
        const st = (f: any): TextStyle | undefined =>
          f && typeof f === "object" && "style" in f ? f.style : undefined;

        if (c) {
          if (st(c.offeredAtPrice)) styles.amount = st(c.offeredAtPrice)!;
          if (st(c.realtorName)) styles.fullName = st(c.realtorName)!;
          if (st(c.emailLink)) styles.email = st(c.emailLink)!;
          if (st(c.companyName)) styles.propertyName = st(c.companyName)!;
          if (st(c.propertyNotesTitle)) styles.roadName = st(c.propertyNotesTitle)!;
          if (st(c.propertyNotesDescription))
            styles.description = st(c.propertyNotesDescription)!;
          if (st(c.expandedDetail1Title))
            styles.byLawLabel = st(c.expandedDetail1Title)!;
          if (st(c.expandedDetail1Description))
            styles.byLawRestrictions = st(c.expandedDetail1Description)!;
          if (st(c.expandedDetail2Title))
            styles.maintFeesLabel = st(c.expandedDetail2Title)!;
          if (st(c.expandedDetail2Description))
            styles.maintFees = st(c.expandedDetail2Description)!;
          if (st(c.expandedDetail3Title))
            styles.maintFeesIncludeLabel = st(c.expandedDetail3Title)!;
          if (st(c.expandedDetail3Description))
            styles.maintFeesInclude = st(c.expandedDetail3Description)!;
          if (st(c.expandedDetail4Title))
            styles.featuresIncludedLabel = st(c.expandedDetail4Title)!;
          if (st(c.expandedDetail4Description))
            styles.featuresIncluded = st(c.expandedDetail4Description)!;

          const od = c.otherDetails as Record<string, any> | undefined;
          if (od) {
            if (st(od.headline)) styles.headline = st(od.headline)!;
            if (st(od.subheadline)) styles.subheadline = st(od.subheadline)!;
            if (st(od.amenities)) styles.amenities = st(od.amenities)!;
            if (st(od.view)) styles.view = st(od.view)!;
            if (st(od.bedroom)) styles.bedroom = st(od.bedroom)!;
            if (st(od.bathroom)) styles.bathroom = st(od.bathroom)!;
            if (st(od.sqft)) styles.sqft = st(od.sqft)!;
            if (st(od.builtYear)) styles.builtYear = st(od.builtYear)!;
            if (st(od.number)) styles.number = st(od.number)!;
            if (st(od.addressCode)) styles.addressCode = st(od.addressCode)!;
            if (st(od.addressHash)) styles.addressHash = st(od.addressHash)!;
            if (st(od.cityLine)) styles.cityLine = st(od.cityLine)!;
            if (st(od.contactLabel)) styles.contactLabel = st(od.contactLabel)!;
            if (st(od.phoneLabel)) styles.phoneLabel = st(od.phoneLabel)!;
            if (st(od.emailLabel)) styles.emailLabel = st(od.emailLabel)!;
            if (st(od.bedroomLabel)) styles.bedroomLabel = st(od.bedroomLabel)!;
            if (st(od.bathroomLabel))
              styles.bathroomLabel = st(od.bathroomLabel)!;
            if (st(od.sqftLabel)) styles.sqftLabel = st(od.sqftLabel)!;
            if (st(od.builtYearLabel))
              styles.builtYearLabel = st(od.builtYearLabel)!;
            if (st(od.roadLabelBefore))
              styles.roadLabelBefore = st(od.roadLabelBefore)!;
            if (st(od.roadLabelAfter))
              styles.roadLabelAfter = st(od.roadLabelAfter)!;
            if (st(od.byLawLabel)) styles.byLawLabel = st(od.byLawLabel)!;
            if (st(od.maintFeesLabel))
              styles.maintFeesLabel = st(od.maintFeesLabel)!;
            if (st(od.maintFeesIncludeLabel))
              styles.maintFeesIncludeLabel = st(od.maintFeesIncludeLabel)!;
            if (st(od.featuresIncludedLabel))
              styles.featuresIncludedLabel = st(od.featuresIncludedLabel)!;
            if (st(od.siteInfluencesLabel))
              styles.siteInfluencesLabel = st(od.siteInfluencesLabel)!;
            if (st(od.amenitiesLabel))
              styles.amenitiesLabel = st(od.amenitiesLabel)!;
            if (st(od.viewLabel)) styles.viewLabel = st(od.viewLabel)!;
            if (st(od.disclaimerText))
              styles.disclaimerText = st(od.disclaimerText)!;
          }
        }

        setFieldStyles((prev) => ({ ...prev, ...styles }));

        const sDeleted =
          (state as any).deletedImageSlots ||
          (payload as any).deletedImageSlots ||
          (payload.content as any)?.deletedImageSlots ||
          deletedImageSlots ||
          [];
        if (
          (state as any).deletedImageSlots ||
          (payload as any).deletedImageSlots ||
          (payload.content as any)?.deletedImageSlots
        ) {
          setDeletedImageSlots(sDeleted);
        }

        const rawDefaultAgentLogo =
          (orderData?.agent as any)?.company_logo_url ||
          (orderData?.agent as any)?.company_logo ||
          (orderData?.agent as any)?.logo_url ||
          (orderData?.agent as any)?.logo ||
          (orderData as any)?.property?.realtor_logo ||
          (orderData as any)?.realtor_logo ||
          (orderData as any)?.organization?.company_logo_url ||
          (orderData as any)?.organization?.logo_url ||
          (orderData as any)?.organization?.company_logos_urls?.[0] ||
          (orderData?.agent as any)?.avatar_url ||
          null;
        const defaultAgentLogo =
          typeof rawDefaultAgentLogo === "string"
            ? rawDefaultAgentLogo
            : typeof rawDefaultAgentLogo?.url === "string"
              ? rawDefaultAgentLogo.url
              : null;

        if (rawOtherDetails.imageSettings) {
          setImageSettings((prev) => ({
            ...prev,
            ...(rawOtherDetails.imageSettings as typeof imageSettings),
          }));
        }

        if (state.images) {
          const loadedImages = state.images as unknown as typeof images;
          const logoUrl =
            loadedImages.image2 ||
            loadedImages.image8 ||
            defaultAgentLogo ||
            null;
          const sProcessing =
            (state as any).processingSlots ||
            (payload as any).processingSlots ||
            rawOtherDetails.processingSlots ||
            {};
          setProcessingSlots(sProcessing);
          setImages((prev) =>
            featureSheetService.mergeResolvedImages(
              prev,
              {
                ...loadedImages,
                ...(loadedImages.image2 || logoUrl
                  ? { image2: loadedImages.image2 || logoUrl }
                  : {}),
                ...(loadedImages.image8 || logoUrl
                  ? { image8: loadedImages.image8 || logoUrl }
                  : {}),
              },
              sProcessing,
              sDeleted,
            ),
          );
        } else if (defaultAgentLogo) {
          setImages((prev) => ({
            ...prev,
            image2: prev.image2 || defaultAgentLogo,
            image8: prev.image8 || defaultAgentLogo,
          }));
        }
        if (state.imageScales)
          setScale((prev) => ({
            ...prev,
            ...(state.imageScales as unknown as typeof scale),
          }));
        if (state.imagePositions)
          setPosition((prev) => ({
            ...prev,
            ...(state.imagePositions as unknown as typeof position),
          }));
        if (state.imageRotations)
          setRotation((prev) => ({
            ...prev,
            ...(state.imageRotations as unknown as typeof rotation),
          }));
      },
    }));

    // ── Image Handlers ─────────────────────────────────────────────────────────
    const handleImageChange = (
      key: keyof typeof images,
      e: React.ChangeEvent<HTMLInputElement>,
    ) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        const url = URL.createObjectURL(file);
        setDeletedImageSlots((prev) => prev.filter((s) => s !== String(key)));
        setImages((prev) => ({ ...prev, [key]: url }));
        setScale((prev) => ({ ...prev, [key]: 1 }));
        setPosition((prev) => ({ ...prev, [key]: { x: 0, y: 0 } }));
        setRotation((prev) => ({ ...prev, [key]: 0 }));
      }
    };

    const handleDelete = (
      key: keyof typeof images,
      refObj: React.RefObject<HTMLInputElement | null>,
    ) => {
      setDeletedImageSlots((prev) =>
        prev.includes(String(key)) ? prev : [...prev, String(key)],
      );
      setImages((prev) => ({ ...prev, [key]: null }));
      setScale((prev) => ({ ...prev, [key]: 1 }));
      setPosition((prev) => ({ ...prev, [key]: { x: 0, y: 0 } }));
      setRotation((prev) => ({ ...prev, [key]: 0 }));
      if (refObj.current) refObj.current.value = "";
    };

    const handleZoom = (key: keyof typeof images, direction: "in" | "out") => {
      setScale((prev) => {
        const newScale = direction === "in" ? prev[key] + 0.1 : prev[key] - 0.1;
        return { ...prev, [key]: Math.min(Math.max(newScale, 0.1), 5) };
      });
    };

    const handleRotate = (key: keyof typeof images) => {
      setRotation((prev) => ({ ...prev, [key]: (prev[key] + 90) % 360 }));
    };

    const handleMouseDown = (key: keyof typeof images, e: React.MouseEvent) => {
      if (e.altKey) return;
      setDragging((prev) => ({ ...prev, [key]: true }));
      lastPosition.current[key] = { x: e.clientX, y: e.clientY };
    };

    const handleMouseMove = (key: keyof typeof images, e: React.MouseEvent) => {
      if (!dragging[key]) return;
      const dx = (e.clientX - lastPosition.current[key].x) / 0.55;
      const dy = (e.clientY - lastPosition.current[key].y) / 0.55;

      setPosition((prev) => ({
        ...prev,
        [key]: { x: prev[key].x + dx, y: prev[key].y + dy },
      }));

      lastPosition.current[key] = { x: e.clientX, y: e.clientY };
    };

    const handleMouseUp = (key: keyof typeof images) => {
      setDragging((prev) => ({ ...prev, [key]: false }));
    };

    const handleMouseLeave = (key: keyof typeof images) => {
      setDragging((prev) => ({ ...prev, [key]: false }));
    };

    const handleGalleryImageSelect = (imageUrl: string) => {
      if (!currentImageSlot) return;
      setDeletedImageSlots((prev) =>
        prev.filter((s) => s !== currentImageSlot),
      );
      setImages((prev) => ({ ...prev, [currentImageSlot]: imageUrl }));
      setScale((prev) => ({
        ...prev,
        [currentImageSlot as keyof typeof scale]: 1,
      }));
      setPosition((prev) => ({
        ...prev,
        [currentImageSlot as keyof typeof position]: { x: 0, y: 0 },
      }));
      setRotation((prev) => ({
        ...prev,
        [currentImageSlot as keyof typeof rotation]: 0,
      }));
      setShowGallery(false);
      setCurrentImageSlot(null);
    };

    const openImageSourceModal = (imageSlot: string, e?: React.MouseEvent) => {
      if (e?.altKey) return;
      setCurrentImageSlot(imageSlot);
      setShowGallery(true);
    };

    // Helper renderer for Three-Layer Image Pattern
    const renderImageSlot = (
      slotKey: keyof typeof images,
      containerClass: string,
      zoomClass = "bottom-2 right-2",
      editClass = "top-2 right-10",
      deleteClass = "top-2 right-2",
      rotateClass = "top-2 right-[72px]",
      isLogoSlot = false,
      objectFit: "contain" | "cover" = "cover",
    ) => {
      const refObj = fileInputRefs[slotKey];
      const settings = imageSettings[slotKey] || {
        showBorder: true,
        showWhiteBg: true,
        showShadow: true,
      };

      let effectiveContainerClass = containerClass;
      let containerStyle: React.CSSProperties | undefined;

      if (isLogoSlot) {
        if (!settings.showBorder) {
          effectiveContainerClass =
            effectiveContainerClass.replace(/\bborder\S*/g, "").trim() +
            " !border-transparent !border-0";
        }
        if (!settings.showWhiteBg) {
          effectiveContainerClass =
            effectiveContainerClass.replace(/\bbg-\S*/g, "").trim() +
            " !bg-transparent";
        }
        if (!settings.showShadow) {
          effectiveContainerClass = effectiveContainerClass
            .replace(/\bshadow\S*/g, "")
            .trim();
        }
        containerStyle = {
          backgroundColor: settings.showWhiteBg ? "#ffffff" : "transparent",
          borderColor: settings.showBorder ? "#ffffff" : "transparent",
          ...(settings.showShadow ? {} : { boxShadow: "none" }),
        };
      }

      const slotActive = isSlotActive(slotKey);

      return (
        <div
          data-image-slot="true"
          data-slot-type={isLogoSlot ? "logo" : undefined}
          data-logo-slot={isLogoSlot ? "true" : undefined}
          className={`${effectiveContainerClass} relative overflow-hidden group cursor-pointer select-none`}
          style={containerStyle}
          onMouseEnter={() => setHoveredSlot(slotKey)}
          onMouseLeave={() => setHoveredSlot(null)}
          onClick={(e) => {
            if (e.altKey) return;
            e.stopPropagation();
            setActiveSlot(slotKey);
          }}
        >
          {/* Canva-style Box Indicator */}
          <BoxIndicator isVisible={slotActive} />

          {/* Top-Left Image Controls Toolbar (Logo slots only): Border, Shadow, White Background */}
          {isLogoSlot && (
            <div
              data-html2canvas-ignore="true"
              className={`absolute top-1.5 left-1.5 z-30 flex gap-0.5 ${
                slotActive
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
              } print:hidden`}
            >
              {/* Button 1: Border Toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleImageSetting(slotKey, "showBorder");
                }}
                className={`p-1 rounded-full shadow text-xs transition-colors ${
                  settings.showBorder
                    ? "bg-[#8B3DFF] text-white"
                    : "bg-white text-gray-700 hover:bg-gray-100"
                }`}
                title={settings.showBorder ? "Hide Border" : "Show Border"}
              >
                <Square className="w-3 h-3" />
              </button>

              {/* Button 2: Shadow Toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleImageSetting(slotKey, "showShadow");
                }}
                className={`p-1 rounded-full shadow text-xs transition-colors ${
                  settings.showShadow
                    ? "bg-[#8B3DFF] text-white"
                    : "bg-white text-gray-700 hover:bg-gray-100"
                }`}
                title={settings.showShadow ? "Hide Shadow" : "Show Shadow"}
              >
                <Layers className="w-3 h-3" />
              </button>

              {/* Button 3: White Background Toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleImageSetting(slotKey, "showWhiteBg");
                }}
                className={`p-1 rounded-full shadow text-xs transition-colors ${
                  settings.showWhiteBg
                    ? "bg-[#8B3DFF] text-white"
                    : "bg-white text-gray-700 hover:bg-gray-100"
                }`}
                title={
                  settings.showWhiteBg
                    ? "Hide White Background (Make Transparent)"
                    : "Show White Background"
                }
              >
                <Sun className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* LAYER 2: Mouse Event Container */}
          <div
            className="w-full h-full relative overflow-hidden flex items-center justify-center"
            onMouseMove={(e) => handleMouseMove(slotKey, e)}
            onMouseUp={() => handleMouseUp(slotKey)}
            onMouseLeave={() => handleMouseLeave(slotKey)}
          >
            {images[slotKey] ? (
              <>
                {/* LAYER 3: Drag Wrapper + ImageEditor */}
                <div
                  className="w-full h-full cursor-grab active:cursor-grabbing"
                  onMouseDown={(e) => handleMouseDown(slotKey, e)}
                >
                  <ImageEditor
                    src={images[slotKey]!}
                    scale={scale[slotKey]}
                    position={position[slotKey]}
                    rotation={rotation[slotKey]}
                    objectFit={objectFit}
                    isProcessing={Boolean(processingSlots[slotKey])}
                  />
                </div>

                {/* Zoom Controls (NO data-html2canvas-ignore) */}
                <div
                  className={`absolute ${zoomClass} flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto z-20`}
                >
                  <button
                    type="button"
                    onClick={() => handleZoom(slotKey, "in")}
                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4 text-gray-700" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleZoom(slotKey, "out")}
                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4 text-gray-700" />
                  </button>
                </div>

                {/* Rotate Button */}
                <button
                  type="button"
                  onClick={() => handleRotate(slotKey)}
                  className={`absolute ${rotateClass} z-20 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden`}
                  title="Rotate image"
                >
                  <RotateCw className="w-4 h-4 text-gray-700" />
                </button>

                {/* Edit Button */}
                <button
                  type="button"
                  onClick={(e) => openImageSourceModal(slotKey, e)}
                  className={`absolute ${editClass} z-20 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto`}
                  title="Edit image"
                >
                  <Pencil className="w-4 h-4 text-gray-700" />
                </button>

                {/* Delete Button */}
                <button
                  type="button"
                  onClick={() => handleDelete(slotKey, refObj)}
                  className={`absolute ${deleteClass} z-20 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto`}
                  title="Delete image"
                >
                  <Trash className="w-4 h-4 text-red-500" />
                </button>
              </>
            ) : (
              <div
                data-html2canvas-ignore="true"
                onClick={(e) => openImageSourceModal(slotKey, e)}
                className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400 font-medium text-sm hover:bg-gray-300 transition-colors"
              >
                Select Image
              </div>
            )}

            <input
              type="file"
              accept="image/*"
              ref={refObj}
              onChange={(e) => handleImageChange(slotKey, e)}
              className="hidden"
            />
          </div>
        </div>
      );
    };

    return (
      <div className="w-full flex flex-col items-center justify-center font-alexandria py-8 gap-0">
        {showGallery && (
          <FileManagerGallery
            isOpen={showGallery}
            onClose={() => {
              setShowGallery(false);
              setCurrentImageSlot(null);
            }}
            onImageSelect={handleGalleryImageSelect}
          usedImageUrls={Object.values(images).filter((url): url is string => Boolean(url))}
          />
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* SPREAD 1: TOP SHEET BANNERS (PAGE 4 | PAGE 1)                       */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <div
          data-html2canvas-ignore="true"
          className="w-[17in] flex items-center justify-between gap-6 select-none"
          style={{ zoom: 0.55, margin: "0 auto 32px auto" }}
        >
          <div className="w-1/2 text-center text-gray-500 font-semibold text-[20px] tracking-widest uppercase">
            PAGE 4
          </div>
          <div className="w-1/2 text-center text-gray-500 font-semibold text-[20px] tracking-widest uppercase">
            PAGE 1
          </div>
        </div>

        {/* SPREAD 1: CONTAINER 1 (.pdf-page) */}
        <div
          className="flex items-stretch pdf-page bg-white shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
          style={{
            width: showBleed ? "17.25in" : "17.0in",
            height: showBleed ? "11.25in" : "11.0in",
            zoom: 0.55,
            margin: "0 auto",
            marginBottom: "40px",
          }}
        >
          {/* Full Bleed Green Background on Right Page (Page 1) */}
          <div
            className="absolute inset-y-0 right-0 w-1/2 z-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
            }}
          />

          {/* SPREAD 1: CONTAINER 2 (SafeZoneWrapper) */}
          <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
            {/* SPREAD 1: CONTAINER 3 (Content Container) */}
            <div className="relative w-full h-full flex items-stretch font-alexandria">
              {/* ───────────────────────────────────────────────────────────── */}
              {/* PAGE 4 (LEFT HALF): Floor Plan / Main Image on White          */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="w-1/2 relative h-full flex flex-col justify-between bg-white overflow-visible">
                {/* Main Image 1 (Floor Plan) — Inside safezone with 20px less height */}
                <div className="absolute inset-x-0 top-0 bottom-[100px] z-10 bg-white flex items-center justify-center">
                  {renderImageSlot(
                    "image1",
                    "w-full h-full bg-white",
                    "bottom-3 right-3",
                    "top-4 right-10",
                    "top-4 right-2",
                    "top-4 right-[72px]",
                    false,
                    "contain",
                  )}
                </div>

                {/* Contact Box (Top Left Over Main Image - Touching Top Edge) */}
                <div
                  className="absolute left-[40px] w-[180px] z-20"
                  style={{ top: showBleed ? "-0.375in" : "-0.25in" }}
                >
                  <div
                    data-safezone-container="true"
                    className={`flex flex-col gap-1 px-1.5 pt-16 pb-3.5 relative border-[3.5px] border-solid border-transparent bg-clip-padding rounded-none transition-all duration-150 group/sec ${
                      lockedSections.contact
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                    }`}
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                      backgroundOrigin: "border-box",
                      backgroundClip: "padding-box",
                    }}
                  >
                    {/* Section Lock Button */}
                    <button
                      type="button"
                      data-html2canvas-ignore="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSectionLock("contact");
                      }}
                      className={`absolute top-2 right-2 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                        lockedSections.contact
                          ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                          : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                      }`}
                      title={
                        lockedSections.contact
                          ? "Unlock Contact Section"
                          : "Lock Contact Section"
                      }
                    >
                      {lockedSections.contact ? (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Lock</span>
                        </>
                      )}
                    </button>

                    {/* Agent Name */}
                    {!isFieldDeleted("contactName") && (
                      <DraggableBox
                        id="fullName"
                        position={fieldPositions.fullName}
                        onPositionChange={updateFieldPosition}
                        label="Agent Name"
                        zoom={0.55}
                        disabled={lockedSections.contact}
                        onDelete={() =>
                          removeStandardField(
                            "contactName",
                            "Agent Name",
                            fullName,
                            "Page 4 - Contact",
                            fieldStyles.fullName,
                          )
                        }
                        deleteTitle="Remove Agent Name"
                      >
                        <div className="font-normal text-[12px] text-[#B3B394] flex flex-col">
                          <StyledInput
                            value={contactLabel}
                            onChange={(e) => setContactLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("contactLabel", s)
                            }
                            inputStyle={fieldStyles.contactLabel}
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="font-normal text-[12px] leading-[1.2] text-[#B3B394] bg-transparent text-left w-full focus:outline-none border-none placeholder-[#B3B394] uppercase whitespace-nowrap"
                            placeholder="CONTACT:"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            inputStyle={fieldStyles.fullName}
                            onChangeStyle={(s) =>
                              updateFieldStyle("fullName", s)
                            }
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="text-[12px] font-normal text-[#B3B394] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-[#B3B394] placeholder:font-normal uppercase"
                            placeholder="FIRSTNAME LASTNAME"
                          />
                        </div>
                      </DraggableBox>
                    )}

                    {/* Company / Brokerage */}
                    {!isFieldDeleted("contactBrokerage") && (
                      <DraggableBox
                        id="propertyName"
                        position={fieldPositions.propertyName}
                        onPositionChange={updateFieldPosition}
                        label="Brokerage"
                        zoom={0.55}
                        disabled={lockedSections.contact}
                        onDelete={() =>
                          removeStandardField(
                            "contactBrokerage",
                            "Brokerage",
                            propertyName,
                            "Page 4 - Contact",
                            fieldStyles.propertyName,
                          )
                        }
                        deleteTitle="Remove Brokerage"
                      >
                        <StyledInput
                          value={propertyName}
                          onChange={(e) => setPropertyName(e.target.value)}
                          inputStyle={fieldStyles.propertyName}
                          onChangeStyle={(s) =>
                            updateFieldStyle("propertyName", s)
                          }
                          style={{ fontFamily: "GothicRegular, sans-serif" }}
                          className="text-[11px] font-normal h-auto leading-[1.2] bg-transparent text-left text-white w-full focus:outline-none border-none placeholder-white placeholder:font-[300]"
                          placeholder="Macdonald Realty"
                        />
                      </DraggableBox>
                    )}

                    <hr className="border-t-2 my-2 border-dotted border-white w-full" />

                    {/* Phone */}
                    {!isFieldDeleted("contactPhone") && (
                      <DraggableBox
                        id="number"
                        position={fieldPositions.number}
                        onPositionChange={updateFieldPosition}
                        label="Phone"
                        zoom={0.55}
                        disabled={lockedSections.contact}
                        onDelete={() =>
                          removeStandardField(
                            "contactPhone",
                            "Phone",
                            number,
                            "Page 4 - Contact",
                            fieldStyles.number,
                          )
                        }
                        deleteTitle="Remove Phone"
                      >
                        <div className="flex gap-1 text-white text-[10px] items-center whitespace-nowrap">
                          <StyledInput
                            value={phoneLabel}
                            onChange={(e) => setPhoneLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("phoneLabel", s)
                            }
                            inputStyle={fieldStyles.phoneLabel}
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="text-white text-[10px] font-light bg-transparent text-left focus:outline-none border-none placeholder-white whitespace-nowrap"
                            placeholder="Phone:"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={number}
                            onChange={(e) => setNumber(e.target.value)}
                            inputStyle={fieldStyles.number}
                            onChangeStyle={(s) => updateFieldStyle("number", s)}
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="font-light inline text-[10px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-white placeholder:font-[300]"
                            placeholder="604.000.0000"
                          />
                        </div>
                      </DraggableBox>
                    )}

                    {/* Email */}
                    {!isFieldDeleted("contactEmail") && (
                      <DraggableBox
                        id="email"
                        position={fieldPositions.email}
                        onPositionChange={updateFieldPosition}
                        label="Email"
                        zoom={0.55}
                        disabled={lockedSections.contact}
                        onDelete={() =>
                          removeStandardField(
                            "contactEmail",
                            "Email",
                            email,
                            "Page 4 - Contact",
                            fieldStyles.email,
                          )
                        }
                        deleteTitle="Remove Email"
                      >
                        <div className="flex gap-1 text-white text-[10px] items-center whitespace-nowrap">
                          <StyledInput
                            value={emailLabel}
                            onChange={(e) => setEmailLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("emailLabel", s)
                            }
                            inputStyle={fieldStyles.emailLabel}
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="text-white text-[10px] font-light bg-transparent text-left focus:outline-none border-none placeholder-white whitespace-nowrap"
                            placeholder="Email:"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            inputStyle={fieldStyles.email}
                            onChangeStyle={(s) => updateFieldStyle("email", s)}
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="font-light inline text-[10px] h-auto leading-[1.2] bg-transparent text-left w-[180px] focus:outline-none border-none placeholder-white placeholder:font-[300]"
                            placeholder="first@last.com"
                          />
                        </div>
                      </DraggableBox>
                    )}
                  </div>
                </div>

                {/* Page 4 Bottom Section */}
                <div className="absolute bottom-0 w-full z-20">
                  {/* Stepped Gradient Swatches & Bar */}
                  <div className="flex gap-1.5 absolute bottom-[62px] right-0 h-[26px] items-center">
                    <div
                      className="opacity-[25%] w-[28px] h-[26px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                    <div
                      className="opacity-[50%] w-[28px] h-[26px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                    <div
                      className="opacity-[75%] w-[28px] h-[26px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                    <div
                      className="flex w-[320px] h-[26px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                  </div>

                  {/* Disclaimer Section */}
                  <div className="absolute bottom-[4px] right-0 px-4 py-1 z-2 w-[72%]">
                    <div
                      data-safezone-container="true"
                      className={`flex gap-2 text-gray-500 relative border-[3.5px] border-solid border-transparent rounded-none transition-all duration-150 group/sec ${
                        lockedSections.disclaimer
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                    >
                      {/* Section Lock Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("disclaimer");
                        }}
                        className={`absolute -top-3 right-0 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.disclaimer
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.disclaimer
                            ? "Unlock Disclaimer Section"
                            : "Lock Disclaimer Section"
                        }
                      >
                        {lockedSections.disclaimer ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Lock</span>
                          </>
                        )}
                      </button>

                      <span className="flex flex-col mt-1 shrink-0">
                        <House className="w-4 h-4 text-gray-400" />
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 8 8"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M1.07208 6.90507H1.20908C1.29908 6.90507 1.36508 6.90507 1.41708 6.95207C1.46108 6.99307 1.48508 7.04807 1.48508 7.11207C1.48508 7.22007 1.40508 7.30107 1.28408 7.30107H1.19308L1.47508 7.75507H1.58608L1.35708 7.38907C1.48808 7.37607 1.58608 7.25507 1.58608 7.11207C1.58608 7.01407 1.53908 6.91807 1.46108 6.86707C1.39608 6.81707 1.32508 6.81007 1.23408 6.81007H0.981079V7.75507H1.07208V6.90507Z"
                            fill="#888888"
                          />
                          <path
                            d="M1.93073 6.81015V7.75415H2.41973V7.66515H2.02373V7.32915H2.41973V7.23415H2.02373V6.90415H2.41973V6.81015H1.93073Z"
                            fill="#888888"
                          />
                          <path
                            d="M3.04311 6.81015L2.67511 7.75415H2.77411L2.88611 7.45715H3.30711L3.42011 7.75415H3.51911L3.15411 6.81015H3.04311ZM3.09611 6.89915L3.27511 7.37315H2.92011L3.09611 6.89915Z"
                            fill="#888888"
                          />
                          <path
                            d="M3.7901 6.81015V7.75415H4.2151V7.66515H3.8821V6.81015H3.7901Z"
                            fill="#888888"
                          />
                          <path
                            d="M4.39758 6.81015V6.90415H4.58758V7.75415H4.67958V6.90415H4.86958V6.81015H4.39758Z"
                            fill="#888888"
                          />
                          <path
                            d="M5.06702 7.27662C5.06702 7.56062 5.27402 7.77362 5.54502 7.77362C5.68702 7.77362 5.80902 7.71862 5.90602 7.61262C5.99002 7.52262 6.03102 7.41062 6.03102 7.27662C6.03102 7.14462 5.98202 7.02362 5.88502 6.93162C5.79302 6.83962 5.68002 6.79162 5.54802 6.79162C5.41702 6.79162 5.30602 6.83962 5.21402 6.92862C5.11902 7.02362 5.06702 7.14462 5.06702 7.27662ZM5.16202 7.27662C5.16202 7.16162 5.22002 7.04762 5.30702 6.97162C5.37602 6.91262 5.45902 6.88262 5.54502 6.88262C5.76502 6.88262 5.93702 7.06462 5.93702 7.27662C5.93702 7.50762 5.76502 7.68462 5.55402 7.68462C5.33602 7.68462 5.16202 7.51362 5.16202 7.27662Z"
                            fill="#888888"
                          />
                          <path
                            d="M6.43873 6.90507H6.57373C6.66173 6.90507 6.72973 6.90507 6.77973 6.95207C6.82773 6.99307 6.84873 7.04807 6.84873 7.11207C6.84873 7.22007 6.76873 7.30107 6.64773 7.30107H6.55773L6.83973 7.75507H6.94873L6.71973 7.38907C6.85373 7.37607 6.94873 7.25507 6.94873 7.11207C6.94873 7.01407 6.90173 6.91807 6.82773 6.86707C6.75973 6.81707 6.68873 6.81007 6.60073 6.81007H6.34473V7.75507H6.43873V6.90507Z"
                            fill="#888888"
                          />
                          <path
                            d="M0.880005 6.474H6.89398V0.460997H0.880005V6.474ZM4.07703 1.183H4.74799C5.36499 1.245 5.81501 1.728 5.80701 2.328C5.80201 2.92 5.35999 3.386 4.74799 3.449H4.07703V1.183ZM3.42798 5.714H1.73199V1.178H3.42798V5.714ZM4.07703 5.724V3.467L6.427 5.724H4.07703Z"
                            fill="#888888"
                          />
                          <path
                            d="M7.07922 6.6356C7.03422 6.6356 6.99122 6.6546 6.96222 6.6886C6.92922 6.7186 6.91022 6.7646 6.91022 6.8076C6.91022 6.8516 6.92722 6.8956 6.96222 6.9276C6.99122 6.9776 7.03422 6.9776 7.07922 6.9776C7.12522 6.9776 7.16922 6.9616 7.20322 6.9276C7.23322 6.8956 7.25122 6.8546 7.25122 6.8076C7.25122 6.7626 7.23322 6.7186 7.20322 6.6886C7.16922 6.6546 7.12722 6.6356 7.07922 6.6356ZM7.23322 6.8076C7.23322 6.8516 7.21822 6.8856 7.19022 6.9156C7.15922 6.9436 7.11922 6.9586 7.07922 6.9586C7.03922 6.9586 7.00322 6.9436 6.97422 6.9156C6.94422 6.8856 6.92922 6.8466 6.92922 6.8076C6.92922 6.7696 6.94422 6.7286 6.97422 6.6976C7.00322 6.6706 7.03822 6.6546 7.07922 6.6546C7.12122 6.6546 7.15922 6.6706 7.19022 6.7016C7.21622 6.7286 7.23322 6.7656 7.23322 6.8076ZM7.08722 6.7066H7.01222V6.9016H7.04322V6.8156H7.08822L7.13122 6.9016H7.16522L7.11922 6.8106C7.15022 6.8076 7.16722 6.7896 7.16722 6.7626C7.16722 6.7236 7.14122 6.7066 7.08722 6.7066ZM7.07922 6.7256C7.11822 6.7256 7.13822 6.7366 7.13822 6.7646C7.13822 6.7896 7.11822 6.7976 7.07922 6.7976H7.04322V6.7256H7.07922Z"
                            fill="#888888"
                          />
                        </svg>
                      </span>

                      {!isFieldDeleted("contactDisclaimer") && (
                        <DraggableBox
                          id="disclaimerText"
                          position={fieldPositions.disclaimerText}
                          onPositionChange={updateFieldPosition}
                          label="Disclaimer"
                          zoom={0.55}
                          disabled={lockedSections.disclaimer}
                          onDelete={() =>
                            removeStandardField(
                              "contactDisclaimer",
                              "Disclaimer",
                              disclaimerText,
                              "Page 4 - Disclaimer",
                              fieldStyles.disclaimerText,
                            )
                          }
                          deleteTitle="Remove Disclaimer"
                        >
                          <StyledInput
                            value={disclaimerText}
                            rows={3}
                            onChange={(e) => setDisclaimerText(e.target.value)}
                            inputStyle={fieldStyles.disclaimerText}
                            onChangeStyle={(s) =>
                              updateFieldStyle("disclaimerText", s)
                            }
                            className="text-[9px] h-auto leading-[1.2] text-gray-500 bg-transparent text-left focus:outline-none border-none placeholder-gray-400"
                            placeholder="Enter disclaimer here"
                          />
                        </DraggableBox>
                      )}
                    </div>
                  </div>

                  {/* Agent Logo Slot 2 (Bottom Left) */}
                  <div className="absolute left-[35px] bottom-[20px] z-20">
                    {renderImageSlot(
                      "image2",
                      "w-[165px] h-[92px] bg-white shadow-[2px_3px_8px_rgba(0,0,0,0.3)] border-[4px] border-white",
                      "bottom-1.5 right-1.5",
                      "top-1.5 right-[28px]",
                      "top-1.5 right-1.5",
                      "top-1.5 right-[52px]",
                      true,
                      "contain",
                    )}
                  </div>
                </div>
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* PAGE 1 (RIGHT HALF): Front Cover Layout                       */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="w-1/2 relative h-full flex flex-col justify-start font-alexandria">
                {/* Top Section: Hero Image 3 with Overlaid Address, Price & Specs Touching Right Edge */}
                <div
                  className="relative h-[550px] overflow-hidden"
                  style={{
                    marginRight: showBleed ? "-0.375in" : "-0.25in",
                    marginTop: "35px",
                  }}
                >
                  {renderImageSlot(
                    "image3",
                    "w-full h-full border-t-[4px] border-b-[4px] border-l-[4px] border-r-0 border-white shadow-[4px_4px_8px_rgba(0,0,0,0.5)]",
                    "bottom-3 left-3",
                    "top-4 right-10",
                    "top-4 right-2",
                    "top-4 right-[72px]",
                    false,
                    "cover",
                  )}

                  {/* Address & Price Box (Top Left of Image 3) */}
                  <div className="flex flex-col gap-1.5 absolute top-0 left-[40px] w-[180px] z-20">
                    <div
                      data-safezone-container="true"
                      className={`px-1.5 py-2.5 relative border-[3.5px] border-solid border-transparent bg-clip-padding rounded-none transition-all duration-150 group/sec flex flex-col items-center text-center ${
                        lockedSections.address
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    >
                      {/* Section Lock Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("address");
                        }}
                        className={`absolute top-1 right-1 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.address
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.address
                            ? "Unlock Address Section"
                            : "Lock Address Section"
                        }
                      >
                        {lockedSections.address ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Lock</span>
                          </>
                        )}
                      </button>

                      {/* Top Address Row: MLS / Code */}
                      {!isFieldDeleted("addressCode") && (
                        <div className="flex items-center justify-center gap-0.5 flex-wrap leading-[1.2]">
                          <DraggableBox
                              id="addressCode"
                              position={fieldPositions.addressCode}
                              onPositionChange={updateFieldPosition}
                              label="MLS / Code"
                              zoom={0.55}
                              disabled={lockedSections.address}
                              containerClassName="w-auto inline-flex items-center shrink-0"
                              className="w-auto inline-flex items-center shrink-0"
                              onDelete={() =>
                                removeStandardField(
                                  "addressCode",
                                  "MLS / Code",
                                  addressCode,
                                  "Page 1 - Address",
                                  fieldStyles.addressCode,
                                )
                              }
                              deleteTitle="Remove MLS Code"
                            >
                              <StyledInput
                                fieldId="addressCode"
                                fieldLabel="MLS / Code"
                                value={addressCode}
                                onChange={(e) => setAddressCode(e.target.value)}
                                inputStyle={fieldStyles.addressCode}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("addressCode", s)
                                }
                                style={{ fontFamily: "Arial, sans-serif" }}
                                className="font-normal text-[22px] h-auto min-w-[2ch] w-auto leading-[1.2] mt-0 bg-transparent text-[#ffffff] text-center focus:outline-none border-none placeholder-[#ffffff] placeholder:font-normal whitespace-nowrap"
                                placeholder="0000-0000"
                                wrapperClassName="w-auto shrink-0"
                              />
                            </DraggableBox>
                        </div>
                      )}

                      {/* Street Line: Suite # + Street Number + Street Name */}
                      {(!isFieldDeleted("roadName") ||
                        !isFieldDeleted("roadLabelBefore") ||
                        !isFieldDeleted("roadLabelAfter")) && (
                        <div className="text-[12px] text-white font-normal uppercase tracking-wide leading-[1.2] mt-0.5 flex items-center justify-center gap-1 flex-wrap">
                          {!isFieldDeleted("roadName") && (
                            <DraggableBox
                              id="roadName"
                              position={fieldPositions.roadName}
                              onPositionChange={updateFieldPosition}
                              label="Suite #"
                              zoom={0.55}
                              disabled={lockedSections.address}
                              containerClassName="w-auto inline-flex items-center shrink-0"
                              className="w-auto inline-flex items-center shrink-0"
                              onDelete={() =>
                                removeStandardField(
                                  "roadName",
                                  "Suite #",
                                  roadName,
                                  "Page 1 - Address",
                                  fieldStyles.roadName,
                                )
                              }
                              deleteTitle="Remove Suite #"
                            >
                              <StyledInput
                                fieldId="roadName"
                                fieldLabel="Suite #"
                                value={roadName}
                                onChange={(e) => setRoadName(e.target.value)}
                                inputStyle={fieldStyles.roadName}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("roadName", s)
                                }
                                style={{ fontFamily: "Arial, sans-serif" }}
                                className="font-normal text-[12px] h-auto min-w-[1ch] w-auto leading-[1.2] mt-0 bg-transparent text-[#ffffff] text-center focus:outline-none border-none placeholder-[#ffffff] placeholder:font-normal whitespace-nowrap"
                                placeholder="0"
                                wrapperClassName="w-auto shrink-0"
                              />
                            </DraggableBox>
                          )}

                          {!isFieldDeleted("roadLabelBefore") && (
                            <DraggableBox
                              id="roadLabelBefore"
                              position={fieldPositions.roadLabelBefore}
                              onPositionChange={updateFieldPosition}
                              label="Street Number"
                              zoom={0.55}
                              disabled={lockedSections.address}
                              containerClassName="w-auto inline-flex items-center shrink-0"
                              className="w-auto inline-flex items-center shrink-0"
                              onDelete={() =>
                                removeStandardField(
                                  "roadLabelBefore",
                                  "Street Number",
                                  roadLabelBefore,
                                  "Page 1 - Address",
                                  fieldStyles.roadLabelBefore,
                                )
                              }
                              deleteTitle="Remove Street Number"
                            >
                              <StyledInput
                                fieldId="roadLabelBefore"
                                fieldLabel="Street Number"
                                value={roadLabelBefore}
                                onChange={(e) =>
                                  setRoadLabelBefore(e.target.value)
                                }
                                inputStyle={fieldStyles.roadLabelBefore}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("roadLabelBefore", s)
                                }
                                style={{ fontFamily: "Arial, sans-serif" }}
                                className="text-[12px] h-auto leading-[1.2] text-white font-normal uppercase bg-transparent text-center focus:outline-none border-none placeholder-white whitespace-nowrap"
                                placeholder="Number"
                                wrapperClassName="w-auto shrink-0"
                              />
                            </DraggableBox>
                          )}

                          {!isFieldDeleted("roadLabelAfter") && (
                            <DraggableBox
                              id="roadLabelAfter"
                              position={fieldPositions.roadLabelAfter}
                              onPositionChange={updateFieldPosition}
                              label="Street Name"
                              zoom={0.55}
                              disabled={lockedSections.address}
                              containerClassName="w-auto inline-flex items-center shrink-0"
                              className="w-auto inline-flex items-center shrink-0"
                              onDelete={() =>
                                removeStandardField(
                                  "roadLabelAfter",
                                  "Street Name",
                                  roadLabelAfter,
                                  "Page 1 - Address",
                                  fieldStyles.roadLabelAfter,
                                )
                              }
                              deleteTitle="Remove Street Name"
                            >
                              <StyledInput
                                fieldId="roadLabelAfter"
                                fieldLabel="Street Name"
                                value={roadLabelAfter}
                                onChange={(e) =>
                                  setRoadLabelAfter(e.target.value)
                                }
                                inputStyle={fieldStyles.roadLabelAfter}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("roadLabelAfter", s)
                                }
                                style={{ fontFamily: "Arial, sans-serif" }}
                                className="text-[12px] h-auto leading-[1.2] text-white font-normal uppercase bg-transparent text-center focus:outline-none border-none placeholder-white whitespace-nowrap"
                                placeholder="Road"
                                wrapperClassName="w-auto shrink-0"
                              />
                            </DraggableBox>
                          )}
                        </div>
                      )}

                      <hr className="border-t-2 mt-2 border-dotted border-white w-full" />

                      {/* City Line */}
                      {!isFieldDeleted("cityLine") && (
                        <DraggableBox
                          id="cityLine"
                          position={fieldPositions.cityLine}
                          onPositionChange={updateFieldPosition}
                          label="City Line"
                          zoom={0.55}
                          disabled={lockedSections.address}
                          onDelete={() =>
                            removeStandardField(
                              "cityLine",
                              "City Line",
                              cityLine,
                              "Page 1 - Address",
                              fieldStyles.cityLine,
                            )
                          }
                          deleteTitle="Remove City Line"
                        >
                          <div className="uppercase mt-2 flex justify-center">
                            <StyledInput
                              value={cityLine}
                              rows={2}
                              onChange={(e) => setCityLine(e.target.value)}
                              inputStyle={fieldStyles.cityLine}
                              onChangeStyle={(s) =>
                                updateFieldStyle("cityLine", s)
                              }
                              style={{ fontFamily: "GothicRegular, sans-serif" }}
                              className="text-[#B3B394] text-[12px] font-normal min-h-[34px] h-auto leading-[1.25] bg-transparent text-center focus:outline-none border-none placeholder-[#B3B394] placeholder:font-normal uppercase"
                              placeholder="BRIGHOUSE SOUTH, RICHMOND"
                            />
                          </div>
                        </DraggableBox>
                      )}
                    </div>

                    {/* Price Block */}
                    {!isFieldDeleted("priceAmount") && (
                      <DraggableBox
                        id="amount"
                        position={fieldPositions.amount}
                        onPositionChange={updateFieldPosition}
                        label="Price"
                        zoom={0.55}
                        disabled={lockedSections.address}
                        onDelete={() =>
                          removeStandardField(
                            "priceAmount",
                            "Price",
                            amount,
                            "Page 1 - Price",
                            fieldStyles.amount,
                          )
                        }
                        deleteTitle="Remove Price"
                      >
                        <div
                          className="flex items-center justify-center text-[30px] font-light mt-0 px-1.5"
                          style={{
                            background:
                              "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                            opacity: 0.95,
                          }}
                        >
                          <StyledInput
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            inputStyle={fieldStyles.amount}
                            onChangeStyle={(s) => updateFieldStyle("amount", s)}
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="font-normal text-center text-[#ffffff] text-[32px] h-auto leading-[1.2] bg-transparent w-full focus:outline-none border-none placeholder-[#ffffff] placeholder:font-normal"
                            placeholder="$000,000"
                          />
                        </div>
                      </DraggableBox>
                    )}
                  </div>

                  {/* Specs Bar Overlay (Bottom Right of Image 3, above overlapping photos) */}
                  <div className="flex gap-1.5 absolute bottom-[70px] right-0 z-20 items-center">
                    <div
                      className="opacity-[25%] w-[26px] h-[28px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                    <div
                      className="opacity-[50%] w-[26px] h-[28px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                    <div
                      className="opacity-[75%] w-[26px] h-[28px]"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    />
                    <div
                      data-safezone-container="true"
                      className={`flex items-center px-2.5 pr-4 h-[35px] min-w-[470px] relative border-[3.5px] border-solid border-transparent bg-clip-padding rounded-none transition-all duration-150 group/sec ${
                        lockedSections.specs
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
                        backgroundOrigin: "border-box",
                        backgroundClip: "padding-box",
                      }}
                    >
                      {/* Section Lock Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("specs");
                        }}
                        className={`absolute -top-3 right-1 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.specs
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.specs
                            ? "Unlock Specs Section"
                            : "Lock Specs Section"
                        }
                      >
                        {lockedSections.specs ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Lock</span>
                          </>
                        )}
                      </button>

                      <div className="font-medium items-center text-[13px] text-[#B3B394] flex flex-nowrap gap-2.5 whitespace-nowrap">
                        {/* Bedroom */}
                        {!isFieldDeleted("specBedroom") && (
                          <DraggableBox
                            id="specBedroom"
                            position={fieldPositions.specBedroom}
                            onPositionChange={updateFieldPosition}
                            label="Bedrooms"
                            zoom={0.55}
                            disabled={lockedSections.specs}
                            containerClassName="w-auto inline-flex items-center shrink-0"
                            className="w-auto inline-flex items-center shrink-0"
                            onDelete={() =>
                              removeStandardField(
                                "specBedroom",
                                "Bedrooms",
                                bedroom,
                                "Page 1 - Specs",
                                fieldStyles.bedroom,
                              )
                            }
                            deleteTitle="Remove Bedrooms"
                          >
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <StyledInput
                                value={bedroom}
                                onChange={(e) => setBedroom(e.target.value)}
                                inputStyle={fieldStyles.bedroom}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("bedroom", s)
                                }
                                className="font-medium text-[13px] bg-transparent text-left w-auto min-w-[1ch] h-auto leading-[1.2] focus:outline-none border-none placeholder-[#B3B394] placeholder:font-[400]"
                                placeholder="0"
                                wrapperClassName="w-auto shrink-0"
                              />
                              <StyledInput
                                value={bedroomLabel}
                                onChange={(e) =>
                                  setBedroomLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.bedroomLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("bedroomLabel", s)
                                }
                                className="font-medium text-[13px] text-[#B3B394] bg-transparent focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="BEDROOM |"
                                wrapperClassName="w-auto shrink-0 whitespace-nowrap"
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Bathroom */}
                        {!isFieldDeleted("specBathroom") && (
                          <DraggableBox
                            id="specBathroom"
                            position={fieldPositions.specBathroom}
                            onPositionChange={updateFieldPosition}
                            label="Bathrooms"
                            zoom={0.55}
                            disabled={lockedSections.specs}
                            containerClassName="w-auto inline-flex items-center shrink-0"
                            className="w-auto inline-flex items-center shrink-0"
                            onDelete={() =>
                              removeStandardField(
                                "specBathroom",
                                "Bathrooms",
                                bathroom,
                                "Page 1 - Specs",
                                fieldStyles.bathroom,
                              )
                            }
                            deleteTitle="Remove Bathrooms"
                          >
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <StyledInput
                                value={bathroom}
                                onChange={(e) => setBathroom(e.target.value)}
                                inputStyle={fieldStyles.bathroom}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("bathroom", s)
                                }
                                className="font-medium text-[13px] bg-transparent text-left w-auto min-w-[1ch] h-auto leading-[1.2] focus:outline-none border-none placeholder-[#B3B394] placeholder:font-[400]"
                                placeholder="0"
                                wrapperClassName="w-auto shrink-0"
                              />
                              <StyledInput
                                value={bathroomLabel}
                                onChange={(e) =>
                                  setBathroomLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.bathroomLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("bathroomLabel", s)
                                }
                                className="font-medium text-[13px] text-[#B3B394] bg-transparent focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="BATHROOM |"
                                wrapperClassName="w-auto shrink-0 whitespace-nowrap"
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Sqft */}
                        {!isFieldDeleted("specSqft") && (
                          <DraggableBox
                            id="specSqft"
                            position={fieldPositions.specSqft}
                            onPositionChange={updateFieldPosition}
                            label="Square Footage"
                            zoom={0.55}
                            disabled={lockedSections.specs}
                            containerClassName="w-auto inline-flex items-center shrink-0"
                            className="w-auto inline-flex items-center shrink-0"
                            onDelete={() =>
                              removeStandardField(
                                "specSqft",
                                "Square Footage",
                                sqft,
                                "Page 1 - Specs",
                                fieldStyles.sqft,
                              )
                            }
                            deleteTitle="Remove Sqft"
                          >
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <StyledInput
                                value={sqft}
                                onChange={(e) => setSqft(e.target.value)}
                                inputStyle={fieldStyles.sqft}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("sqft", s)
                                }
                                className="font-medium text-[13px] bg-transparent text-left h-auto leading-[1.2] w-auto min-w-[2ch] focus:outline-none border-none placeholder-[#B3B394] placeholder:font-[400]"
                                placeholder="000"
                                wrapperClassName="w-auto shrink-0"
                              />
                              <StyledInput
                                value={sqftLabel}
                                onChange={(e) => setSqftLabel(e.target.value)}
                                inputStyle={fieldStyles.sqftLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("sqftLabel", s)
                                }
                                className="font-medium text-[13px] text-[#B3B394] bg-transparent focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="SQ FT |"
                                wrapperClassName="w-auto shrink-0 whitespace-nowrap"
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Built Year */}
                        {!isFieldDeleted("specBuiltYear") && (
                          <DraggableBox
                            id="specBuiltYear"
                            position={fieldPositions.specBuiltYear}
                            onPositionChange={updateFieldPosition}
                            label="Built Year"
                            zoom={0.55}
                            disabled={lockedSections.specs}
                            containerClassName="w-auto inline-flex items-center shrink-0"
                            className="w-auto inline-flex items-center shrink-0"
                            onDelete={() =>
                              removeStandardField(
                                "specBuiltYear",
                                "Built Year",
                                builtYear,
                                "Page 1 - Specs",
                                fieldStyles.builtYear,
                              )
                            }
                            deleteTitle="Remove Built Year"
                          >
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <StyledInput
                                value={builtYearLabel}
                                onChange={(e) =>
                                  setBuiltYearLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.builtYearLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("builtYearLabel", s)
                                }
                                className="font-medium text-[13px] text-[#B3B394] bg-transparent focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="BUILT IN"
                                wrapperClassName="w-auto shrink-0 whitespace-nowrap"
                              />
                              <StyledInput
                                value={builtYear}
                                onChange={(e) => setBuiltYear(e.target.value)}
                                inputStyle={fieldStyles.builtYear}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("builtYear", s)
                                }
                                className="font-medium text-[13px] bg-transparent text-left h-auto leading-[1.2] w-auto min-w-[3ch] focus:outline-none border-none placeholder-[#B3B394] placeholder:font-[400]"
                                placeholder="0000"
                                wrapperClassName="w-auto shrink-0"
                              />
                            </div>
                          </DraggableBox>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Section: 4 Photo Grid with Centered Logo Overlay (Overlapping image3) */}
                <div
                  className="w-full relative z-20 pl-[125px] pr-[15px] pointer-events-none"
                  style={{ marginTop: "-52px" }}
                >
                  <div className="relative w-full">
                    <div className="grid grid-cols-2 gap-3 w-full pointer-events-auto">
                      {renderImageSlot(
                        "image4",
                        "w-full h-[198px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.45)] place-self-center",
                        "bottom-3 right-3",
                        "top-4 right-10",
                        "top-4 right-2",
                        "top-4 right-[72px]",
                      )}
                      {renderImageSlot(
                        "image5",
                        "w-full h-[198px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.45)] place-self-center",
                        "bottom-3 right-3",
                        "top-4 right-10",
                        "top-4 right-2",
                        "top-4 right-[72px]",
                      )}
                      {renderImageSlot(
                        "image6",
                        "w-full h-[198px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.45)] place-self-center",
                        "bottom-3 right-3",
                        "top-4 right-10",
                        "top-4 right-2",
                        "top-4 right-[72px]",
                      )}
                      {renderImageSlot(
                        "image7",
                        "w-full h-[198px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.45)] place-self-center",
                        "bottom-3 right-3",
                        "top-4 right-10",
                        "top-4 right-2",
                        "top-4 right-[72px]",
                      )}
                    </div>

                    {/* Centered Logo Overlay (Image 8) */}
                    <div className="absolute inset-0 m-auto w-[165px] h-[92px] z-30 flex items-center justify-center pointer-events-auto">
                      {renderImageSlot(
                        "image8",
                        "w-[165px] h-[92px] bg-white shadow-[3px_3px_10px_rgba(0,0,0,0.45)] border-[4px] border-white",
                        "bottom-1.5 right-1.5",
                        "top-1.5 right-[28px]",
                        "top-1.5 right-1.5",
                        "top-1.5 right-[52px]",
                        true,
                        "contain",
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </SafeZoneWrapper>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* SPREAD 2: BOTTOM SHEET BANNERS (PAGE 2 | PAGE 3)                    */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <div
          data-html2canvas-ignore="true"
          className="w-[17in] flex items-center justify-between gap-6 select-none"
          style={{ zoom: 0.55, margin: "48px auto 32px auto" }}
        >
          <div className="w-1/2 text-center text-gray-500 font-semibold text-[20px] tracking-widest uppercase">
            PAGE 2
          </div>
          <div className="w-1/2 text-center text-gray-500 font-semibold text-[20px] tracking-widest uppercase">
            PAGE 3
          </div>
        </div>

        {/* SPREAD 2: CONTAINER 1 (.pdf-page) */}
        <div
          className="flex items-stretch pdf-page bg-white shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
          style={{
            width: showBleed ? "17.25in" : "17.0in",
            height: showBleed ? "11.25in" : "11.0in",
            zoom: 0.55,
            margin: "0 auto",
            marginBottom: "40px",
          }}
        >
          {/* Full Bleed Green Background across entire Spread 2 (Pages 2 & 3) */}
          <div
            className="absolute inset-0 z-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(to right, #00843D 0%, #007A38 20%, #006F32 38%, #00652D 54%, #004D22 100%)",
            }}
          />

          {/* SPREAD 2: CONTAINER 2 (SafeZoneWrapper) */}
          <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
            {/* SPREAD 2: CONTAINER 3 (Content Container) */}
            <div className="relative w-full h-full flex gap-8 font-alexandria">
              {/* ───────────────────────────────────────────────────────────── */}
              {/* PAGE 2 (LEFT HALF)                                            */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="w-1/2 flex flex-col gap-6">
                <div className="flex gap-4">
                  {/* Left Column: Headlines, Description & Details */}
                  <div className="w-6/12 flex flex-col justify-between min-h-[494px] h-auto gap-2">
                    {/* Headline & Description Section */}
                    <div
                      data-safezone-container="true"
                      className={`flex flex-col justify-start gap-1.5 px-1 py-2 relative border-[3.5px] border-solid border-transparent rounded-none transition-all duration-150 group/sec ${
                        lockedSections.headlineDesc
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                    >
                      {/* Section Lock Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("headlineDesc");
                        }}
                        className={`absolute top-0 right-0 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.headlineDesc
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.headlineDesc
                            ? "Unlock Headline & Description"
                            : "Lock Headline & Description"
                        }
                      >
                        {lockedSections.headlineDesc ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Lock</span>
                          </>
                        )}
                      </button>

                      {/* Main Headline */}
                      {!isFieldDeleted("headline") && (
                        <DraggableBox
                          id="headline"
                          position={fieldPositions.headline}
                          onPositionChange={updateFieldPosition}
                          label="Main Headline"
                          zoom={0.55}
                          disabled={lockedSections.headlineDesc}
                          onDelete={() =>
                            removeStandardField(
                              "headline",
                              "Main Headline",
                              headline,
                              "Page 2 - Description",
                              fieldStyles.headline,
                            )
                          }
                          deleteTitle="Remove Main Headline"
                        >
                          <StyledInput
                            value={headline}
                            rows={2}
                            onChange={(e) => setHeadline(e.target.value)}
                            inputStyle={fieldStyles.headline}
                            onChangeStyle={(s) =>
                              updateFieldStyle("headline", s)
                            }
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="text-[18px] px-2 text-center tracking-normal leading-[1.2] font-medium text-[#B3B394] bg-transparent focus:outline-none border-none placeholder-[#B3B394]"
                            placeholder="ON TOP OF IT ALL!"
                          />
                        </DraggableBox>
                      )}

                      {/* Description */}
                      {!isFieldDeleted("propertyDescription") && (
                        <DraggableBox
                          id="description"
                          position={fieldPositions.description}
                          onPositionChange={updateFieldPosition}
                          label="Description"
                          zoom={0.55}
                          disabled={lockedSections.headlineDesc}
                          onDelete={() =>
                            removeStandardField(
                              "propertyDescription",
                              "Description",
                              description,
                              "Page 2 - Description",
                              fieldStyles.description,
                            )
                          }
                          deleteTitle="Remove Description"
                        >
                          <StyledInput
                            value={description}
                            rows={10}
                            onChange={(e) => setDescription(e.target.value)}
                            inputStyle={fieldStyles.description}
                            onChangeStyle={(s) =>
                              updateFieldStyle("description", s)
                            }
                            style={{ fontFamily: "GothicRegular, sans-serif" }}
                            className="font-normal text-[12px] min-h-[110px] h-auto z-20 text-white leading-[1.4] bg-transparent text-left focus:outline-none border-none placeholder-white placeholder:font-[400]"
                            placeholder="This centrally located 2 bedroom, 2 bathroom home boasts incredible, totally unobstructed VIEWS overlooking Brighouse Park & to the South and South West providing unhindered privacy. The perfect floorplan with open concept living and cross unit bedrooms. Dark laminate flooring, S/S appliances, Gas range and a large open 'den/nook' area perfect for the home office. Huge private balcony, great building amenities including exercise room, sauna, roof top courtyard and outdoor kids playground. With parking, and storage locker and balance of the 5-10 warranty, this home provides nothing but exceptional value. Call today to set up your viewing. MLS # 000000"
                          />
                        </DraggableBox>
                      )}
                    </div>

                    {/* Details Section Container (50% height) */}
                    <div
                      data-safezone-container="true"
                      className={`flex-1 grid grid-cols-2 gap-2 px-1 py-2 text-white relative border-[3.5px] border-solid border-transparent rounded-none transition-all duration-150 group/sec ${
                        lockedSections.details
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                    >
                      {/* Section Lock Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("details");
                        }}
                        className={`absolute -top-3 right-0 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.details
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.details
                            ? "Unlock Details Section"
                            : "Lock Details Section"
                        }
                      >
                        {lockedSections.details ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Lock</span>
                          </>
                        )}
                      </button>

                      {/* Left Column Details */}
                      <div className="flex flex-col gap-2">
                        {/* By-Law Restrictions */}
                        {!isFieldDeleted("byLawRestrictions") && (
                          <DraggableBox
                            id="byLawRestrictions"
                            position={fieldPositions.byLawRestrictions}
                            onPositionChange={updateFieldPosition}
                            label="By-Law Restrictions"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "byLawRestrictions",
                                "By-Law Restrictions",
                                byLawRestrictions,
                                "Page 2 - Details",
                                fieldStyles.byLawRestrictions,
                              )
                            }
                            deleteTitle="Remove By-Law Restrictions"
                          >
                            <div>
                              <StyledInput
                                value={byLawLabel}
                                onChange={(e) => setByLawLabel(e.target.value)}
                                inputStyle={fieldStyles.byLawLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("byLawLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="BY-LAW RESTRICTIONS:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={byLawRestrictions}
                                rows={2}
                                onChange={(e) =>
                                  setByLawRestrictions(e.target.value)
                                }
                                inputStyle={fieldStyles.byLawRestrictions}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("byLawRestrictions", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#FFFFFF] placeholder:font-[400]"
                                placeholder="Pets Allowed w/Rest., Rentals Allowed"
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Maint Fees */}
                        {!isFieldDeleted("maintFees") && (
                          <DraggableBox
                            id="maintFees"
                            position={fieldPositions.maintFees}
                            onPositionChange={updateFieldPosition}
                            label="Maint. Fees"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "maintFees",
                                "Maint. Fees",
                                maintFees,
                                "Page 2 - Details",
                                fieldStyles.maintFees,
                              )
                            }
                            deleteTitle="Remove Maint. Fees"
                          >
                            <div>
                              <StyledInput
                                value={maintFeesLabel}
                                onChange={(e) =>
                                  setMaintFeesLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.maintFeesLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("maintFeesLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="MAINT. FEES:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={maintFees}
                                rows={1}
                                onChange={(e) => setMaintFees(e.target.value)}
                                inputStyle={fieldStyles.maintFees}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("maintFees", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#FFFFFF] placeholder:font-[400]"
                                placeholder="$000.00"
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Maint Fees Include */}
                        {!isFieldDeleted("maintFeesInclude") && (
                          <DraggableBox
                            id="maintFeesInclude"
                            position={fieldPositions.maintFeesInclude}
                            onPositionChange={updateFieldPosition}
                            label="Maint. Fees Include"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "maintFeesInclude",
                                "Maint. Fees Include",
                                maintFeesInclude,
                                "Page 2 - Details",
                                fieldStyles.maintFeesInclude,
                              )
                            }
                            deleteTitle="Remove Maint. Fees Include"
                          >
                            <div>
                              <StyledInput
                                value={maintFeesIncludeLabel}
                                onChange={(e) =>
                                  setMaintFeesIncludeLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.maintFeesIncludeLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("maintFeesIncludeLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="MAINT. FEES INCLUDE:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={maintFeesInclude}
                                rows={3}
                                onChange={(e) =>
                                  setMaintFeesInclude(e.target.value)
                                }
                                inputStyle={fieldStyles.maintFeesInclude}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("maintFeesInclude", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#ffffff] placeholder:font-[400]"
                                placeholder="Gardening, Garbage Pickup, Gas..."
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Features Included */}
                        {!isFieldDeleted("featuresIncluded") && (
                          <DraggableBox
                            id="featuresIncluded"
                            position={fieldPositions.featuresIncluded}
                            onPositionChange={updateFieldPosition}
                            label="Features Included"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "featuresIncluded",
                                "Features Included",
                                featuresIncluded,
                                "Page 2 - Details",
                                fieldStyles.featuresIncluded,
                              )
                            }
                            deleteTitle="Remove Features Included"
                          >
                            <div>
                              <StyledInput
                                value={featuresIncludedLabel}
                                onChange={(e) =>
                                  setFeaturesIncludedLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.featuresIncludedLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("featuresIncludedLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="FEATURES INCLUDED:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={featuresIncluded}
                                rows={3}
                                onChange={(e) =>
                                  setFeaturesIncluded(e.target.value)
                                }
                                inputStyle={fieldStyles.featuresIncluded}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("featuresIncluded", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#fff] placeholder:font-[400]"
                                placeholder="Clothes Washer/Dryer/Fridge..."
                              />
                            </div>
                          </DraggableBox>
                        )}
                      </div>

                      {/* Right Column Details */}
                      <div className="flex flex-col gap-2">
                        {/* Site Influences */}
                        {!isFieldDeleted("siteInfluences") && (
                          <DraggableBox
                            id="siteInfluences"
                            position={fieldPositions.siteInfluences}
                            onPositionChange={updateFieldPosition}
                            label="Site Influences"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "siteInfluences",
                                "Site Influences",
                                siteInfluences,
                                "Page 2 - Details",
                                fieldStyles.siteInfluences,
                              )
                            }
                            deleteTitle="Remove Site Influences"
                          >
                            <div>
                              <StyledInput
                                value={siteInfluencesLabel}
                                onChange={(e) =>
                                  setSiteInfluencesLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.siteInfluencesLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("siteInfluencesLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="SITE INFLUENCES:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={siteInfluences}
                                rows={3}
                                onChange={(e) =>
                                  setSiteInfluences(e.target.value)
                                }
                                inputStyle={fieldStyles.siteInfluences}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("siteInfluences", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#FFFFFF] placeholder:font-[400]"
                                placeholder="Central Location, Golf Course..."
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* Amenities */}
                        {!isFieldDeleted("amenities") && (
                          <DraggableBox
                            id="amenities"
                            position={fieldPositions.amenities}
                            onPositionChange={updateFieldPosition}
                            label="Amenities"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "amenities",
                                "Amenities",
                                amenities,
                                "Page 2 - Details",
                                fieldStyles.amenities,
                              )
                            }
                            deleteTitle="Remove Amenities"
                          >
                            <div>
                              <StyledInput
                                value={amenitiesLabel}
                                onChange={(e) =>
                                  setAmenitiesLabel(e.target.value)
                                }
                                inputStyle={fieldStyles.amenitiesLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("amenitiesLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="AMENITIES:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={amenities}
                                rows={3}
                                onChange={(e) => setAmenities(e.target.value)}
                                inputStyle={fieldStyles.amenities}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("amenities", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#FFFFFF] placeholder:font-[400]"
                                placeholder="Exercise Centre, Garden..."
                              />
                            </div>
                          </DraggableBox>
                        )}

                        {/* View */}
                        {!isFieldDeleted("view") && (
                          <DraggableBox
                            id="view"
                            position={fieldPositions.view}
                            onPositionChange={updateFieldPosition}
                            label="View"
                            zoom={0.55}
                            disabled={lockedSections.details}
                            onDelete={() =>
                              removeStandardField(
                                "view",
                                "View",
                                view,
                                "Page 2 - Details",
                                fieldStyles.view,
                              )
                            }
                            deleteTitle="Remove View"
                          >
                            <div>
                              <StyledInput
                                value={viewLabel}
                                onChange={(e) => setViewLabel(e.target.value)}
                                inputStyle={fieldStyles.viewLabel}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("viewLabel", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[#B3B394] text-[14px] leading-[1.2] bg-transparent text-left focus:outline-none border-none uppercase whitespace-nowrap"
                                placeholder="VIEW:"
                                wrapperClassName="w-auto whitespace-nowrap"
                              />
                              <StyledInput
                                value={view}
                                rows={2}
                                onChange={(e) => setView(e.target.value)}
                                inputStyle={fieldStyles.view}
                                onChangeStyle={(s) =>
                                  updateFieldStyle("view", s)
                                }
                                style={{ fontFamily: "GothicRegular, sans-serif" }}
                                className="font-normal text-[12px] leading-[1.3] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-[#FFFFFF] placeholder:font-[400]"
                                placeholder="South & SW - Van Isl."
                              />
                            </div>
                          </DraggableBox>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column of Page 2: Images 9 & 10 */}
                  <div className="grid grid-cols-1 gap-6 w-6/12">
                    {renderImageSlot(
                      "image9",
                      "h-[235px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)] z-10",
                      "bottom-2 right-2",
                      "top-2 right-10",
                      "top-2 right-2",
                      "top-2 right-[72px]",
                    )}
                    {renderImageSlot(
                      "image10",
                      "h-[235px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)] z-10",
                      "bottom-2 right-2",
                      "top-2 right-10",
                      "top-2 right-2",
                      "top-2 right-[72px]",
                    )}
                  </div>
                </div>

                {/* Bottom of Page 2: Full-Width Image 11 */}
                {renderImageSlot(
                  "image11",
                  "w-full h-[440px] border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)] place-self-center z-10",
                  "bottom-2 right-2",
                  "top-4 right-10",
                  "top-4 right-2",
                  "top-4 right-[72px]",
                )}
              </div>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* PAGE 3 (RIGHT HALF)                                           */}
              {/* ───────────────────────────────────────────────────────────── */}
              <div className="w-1/2 flex gap-4">
                <div className="w-full flex flex-col gap-6">
                  {/* Row 1: Images 12 & 13 */}
                  <div className="grid grid-cols-2 gap-6">
                    {renderImageSlot(
                      "image12",
                      "h-[235px] z-10 border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)]",
                      "bottom-2 right-2",
                      "top-2 right-10",
                      "top-2 right-2",
                      "top-2 right-[72px]",
                    )}
                    {renderImageSlot(
                      "image13",
                      "h-[235px] z-10 border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)]",
                      "bottom-2 right-2",
                      "top-2 right-10",
                      "top-2 right-2",
                      "top-2 right-[72px]",
                    )}
                  </div>

                  {/* Row 2: Images 14 & 15 */}
                  <div className="grid grid-cols-2 gap-6">
                    {renderImageSlot(
                      "image14",
                      "h-[235px] z-10 border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)]",
                      "bottom-2 right-2",
                      "top-2 right-10",
                      "top-2 right-2",
                      "top-2 right-[72px]",
                    )}
                    {renderImageSlot(
                      "image15",
                      "h-[235px] z-10 border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)]",
                      "bottom-2 right-2",
                      "top-2 right-10",
                      "top-2 right-2",
                      "top-2 right-[72px]",
                    )}
                  </div>

                  {/* Bottom: Wide Image 16 */}
                  {renderImageSlot(
                    "image16",
                    "h-[440px] z-10 border-[4px] border-white shadow-[3px_3px_8px_rgba(0,0,0,0.5)]",
                    "bottom-2 right-2",
                    "top-4 right-10",
                    "top-4 right-2",
                    "top-4 right-[72px]",
                  )}
                </div>
              </div>
            </div>
          </SafeZoneWrapper>
        </div>
      </div>
    );
  },
);

BcfpStandard14.displayName = "BcfpStandard14";

export default BcfpStandard14;
