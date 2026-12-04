import { House, Pencil, Trash, ZoomIn, ZoomOut, RotateCw, Lock, Unlock } from "lucide-react";
import ImageEditor from "./ImageEditor";
import React, { useRef, useState, useEffect, useCallback, forwardRef, useImperativeHandle } from "react";
import { Order } from "../../orders/page";
import "../../../globals.css";
import StyledInput from "./StyledInput";
import ImageSourceModal from "./ImageSourceModal";
import FileManagerGallery from "./fileManagerGallery";
import { useFileManagerContext } from "../FileManagerContext";
import SafeZoneWrapper from "./SafeZoneWrapper";
import DraggableBox from "./DraggableBox";
import { DeletedDetailFieldItem } from "./DeletedFieldsPanel";

// Feature Sheet Service
import { featureSheetService } from "../file-manager";
import type { FeatureSheetPayload, FeatureSheetResponse, TextStyle, StyledTextField } from "../types/featureSheetTypes";

// Interface for methods exposed to parent component
export interface BcfpStandard2Ref {
  exportToPayload: () => Promise<FeatureSheetPayload>;
  importFromPayload: (payload: FeatureSheetResponse) => void;
}

interface BcfpStandard2Props {
  orderData: Order | null;
  showBleed?: boolean;
  showGuide?: boolean;
}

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

const DEFAULT_FIELD_STYLES: Record<string, TextStyle> = {
  title: { fontSize: "48px", textAlign: "center" },
  subtitle: { fontSize: "28px", textAlign: "center" },
  fullName: { fontSize: "28px", textAlign: "right" },
  propertyName: { fontSize: "16px", textAlign: "left" },
  amount: { fontSize: "16px", textAlign: "right" },
  email: { fontSize: "16px", textAlign: "left" },
  description: { fontSize: "14px", textAlign: "left" },
  siteInfluences: { fontSize: "12px", textAlign: "left" },
  grossTaxes: { fontSize: "12px", textAlign: "right" },
  featuresIncluded: { fontSize: "12px", textAlign: "left" },
  outdoorAreas: { fontSize: "12px", textAlign: "right" },
  mlsNumber: { fontSize: "14px", textAlign: "right" },
};

const BcfpStandard2 = forwardRef<BcfpStandard2Ref, BcfpStandard2Props>(
  ({ orderData, showBleed: propShowBleed, showGuide: propShowGuide }, ref) => {
  const showBleed = propShowBleed ?? false;
  const showGuide = propShowGuide ?? true;
  const {
    formData,
    updateFormData,
    setRestoreDetailFieldHandler,
    setRestoreAllDetailFieldsHandler,
  } = useFileManagerContext();
  const [isFocused, setIsFocused] = useState(false);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [propertyName, setPropertyName] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState(``);
  const [siteInfluences, setSiteInfluences] = useState("");
  const [grossTaxes, setGrossTaxes] = useState("");
  const [featuresIncluded, setFeaturesIncluded] = useState("");
  const [outdoorAreas, setOutdoorAreas] = useState("");
  const [mlsNumber, setMlsNumber] = useState("");
  const [phone, setPhone] = useState(formData.phone || "");
  const [linkedin, setLinkedin] = useState(formData.linkedin || "");
  // Per-field style state — tracks user-chosen typography & explicit default textAlign for each StyledInput
  const [fieldStyles, setFieldStyles] = useState<Record<string, TextStyle>>(DEFAULT_FIELD_STYLES);
  const updateFieldStyle = (field: string, style: TextStyle) =>
    setFieldStyles((prev) => ({ ...prev, [field]: style }));

  // Draggable field positions & deletion/lock state
  const [fieldPositions, setFieldPositions] = useState<Record<string, { x: number; y: number }>>(
    (formData as any).fieldPositions || {},
  );
  const updateFieldPosition = useCallback((id: string, pos: { x: number; y: number }) => {
    setFieldPositions((prev) => ({ ...prev, [id]: pos }));
  }, []);

  const [deletedDetailFields, setDeletedDetailFields] = useState<DeletedDetailFieldItem[]>(
    (formData as any).deletedDetailFields || [],
  );
  const [deletedStandardFieldIds, setDeletedStandardFieldIds] = useState<string[]>(
    (formData as any).deletedStandardFieldIds || [],
  );
  const [lockedSections, setLockedSections] = useState<{ header: boolean; contact: boolean; details: boolean }>({
    header: false,
    contact: false,
    details: false,
  });
  const toggleSectionLock = (section: keyof typeof lockedSections) =>
    setLockedSections((prev) => ({ ...prev, [section]: !prev[section] }));

  // Image processing, deletion & active/hover indicator state
  const [processingSlots, setProcessingSlots] = useState<Record<string, boolean>>({});
  const [deletedImageSlots, setDeletedImageSlots] = useState<string[]>([]);
  const [activeSlot, setActiveSlot] = useState<string | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);

  // --- images States ---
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
    image17: null as string | null,
    image18: null as string | null,
  });

  const [scale, setScale] = useState({
    image1: 1, image2: 1, image3: 1, image4: 1, image5: 1, image6: 1,
    image7: 1, image8: 1, image9: 1, image10: 1, image11: 1, image12: 1,
    image13: 1, image14: 1, image15: 1, image16: 1, image17: 1, image18: 1,
  });

  const [position, setPosition] = useState({
    image1: { x: 0, y: 0 }, image2: { x: 0, y: 0 }, image3: { x: 0, y: 0 },
    image4: { x: 0, y: 0 }, image5: { x: 0, y: 0 }, image6: { x: 0, y: 0 },
    image7: { x: 0, y: 0 }, image8: { x: 0, y: 0 }, image9: { x: 0, y: 0 },
    image10: { x: 0, y: 0 }, image11: { x: 0, y: 0 }, image12: { x: 0, y: 0 },
    image13: { x: 0, y: 0 }, image14: { x: 0, y: 0 }, image15: { x: 0, y: 0 },
    image16: { x: 0, y: 0 }, image17: { x: 0, y: 0 }, image18: { x: 0, y: 0 },
  });

  const [rotation, setRotation] = useState({
    image1: 0, image2: 0, image3: 0, image4: 0, image5: 0, image6: 0,
    image7: 0, image8: 0, image9: 0, image10: 0, image11: 0, image12: 0,
    image13: 0, image14: 0, image15: 0, image16: 0, image17: 0, image18: 0,
  });

  const [dragging, setDragging] = useState({
    image1: false, image2: false, image3: false, image4: false, image5: false, image6: false,
    image7: false, image8: false, image9: false, image10: false, image11: false, image12: false,
    image13: false, image14: false, image15: false, image16: false, image17: false, image18: false,
  });

  const lastPosition = useRef({
    image1: { x: 0, y: 0 }, image2: { x: 0, y: 0 }, image3: { x: 0, y: 0 },
    image4: { x: 0, y: 0 }, image5: { x: 0, y: 0 }, image6: { x: 0, y: 0 },
    image7: { x: 0, y: 0 }, image8: { x: 0, y: 0 }, image9: { x: 0, y: 0 },
    image10: { x: 0, y: 0 }, image11: { x: 0, y: 0 }, image12: { x: 0, y: 0 },
    image13: { x: 0, y: 0 }, image14: { x: 0, y: 0 }, image15: { x: 0, y: 0 },
    image16: { x: 0, y: 0 }, image17: { x: 0, y: 0 }, image18: { x: 0, y: 0 },
  });

  const [showImageSourceModal, setShowImageSourceModal] = useState(false);
  const [currentImageSlot, setCurrentImageSlot] = useState<string | null>(null);
  const [showGallery, setShowGallery] = useState(false);

  // --- Refs ---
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
  const fileInputRef17 = useRef<HTMLInputElement | null>(null);
  const fileInputRef18 = useRef<HTMLInputElement | null>(null);

  // Auto-populate from orderData and context
  useEffect(() => {
    if (orderData) {
      const prop = orderData.property;
      const agent = orderData.agent;

      if (prop) {
        if (prop.listing_price) setAmount(prop.listing_price.toString());
        if (prop.description) setDescription(prop.description);
        if (prop.mls_number) setMlsNumber(prop.mls_number);

        // Parse suite & street address cleanly without dumping street address into subtitle
        let suiteVal = (prop.suite || "").toString().trim();
        let rawAddress = (prop.address || (orderData as any).property_address || "").trim();
        if (rawAddress.includes(",")) {
          rawAddress = rawAddress.split(",")[0].trim();
        }
        const suiteMatch =
          rawAddress.match(/^(?:#\s*|suite\s*|unit\s*)?(\d+[A-Za-z]?)\s*[-–—]\s*(.*)$/i) ||
          rawAddress.match(/^(?:#\s*|suite\s+|unit\s+)(\d+[A-Za-z]?)[,\s]+(.*)$/i);
        if (suiteMatch) {
          if (!suiteVal) suiteVal = suiteMatch[1];
          rawAddress = suiteMatch[2].trim();
        }

        const twoNumMatch = rawAddress.match(/^(\d+[A-Za-z]?)\s+(\d+(?:st|nd|rd|th|[A-Za-z])?)\s+(.+)$/i);
        const oneNumMatch = rawAddress.match(/^(\d+[A-Za-z]?)\s+(.+)$/);
        const streetPart = twoNumMatch
          ? `${twoNumMatch[1]} ${twoNumMatch[2]} ${twoNumMatch[3]}`
          : oneNumMatch
            ? `${oneNumMatch[1]} ${oneNumMatch[2]}`
            : rawAddress;

        const cleanTitle = suiteVal && suiteVal !== "0" ? `${suiteVal} - ${streetPart}` : streetPart;
        if (cleanTitle) setTitle(cleanTitle);

        const IGNORED_COUNTRY = /^(CA|Canada)$/i;
        const subArea = ((prop as any).sub_area || "").trim();
        const city = (prop.city || "").trim();
        const province = (prop.province || "").trim();
        const postalCode = (prop.postal_code || "").trim();
        const country = ((prop as any).country || "").trim();

        const locationParts: string[] = [];
        if (subArea) locationParts.push(subArea);
        if (city) locationParts.push(city);
        const provinceClean = IGNORED_COUNTRY.test(province) ? "" : province;
        const provincePostal =
          provinceClean && postalCode
            ? `${provinceClean} ${postalCode}`
            : provinceClean || postalCode;
        if (provincePostal) locationParts.push(provincePostal);
        if (country && !IGNORED_COUNTRY.test(country)) locationParts.push(country);
        if (locationParts.length > 0) setSubtitle(locationParts.join(", "));
      }

      if (agent) {
        if (agent.first_name || agent.last_name)
          setFullName(`${agent.first_name || ""} ${agent.last_name || ""}`.trim());
        if (agent.email) setEmail(agent.email);
        if (agent.company_name) setPropertyName(agent.company_name);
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
      if (agentLogo) {
        setImages((prev) => ({
          ...prev,
          image1: prev.image1 || agentLogo,
        }));
      }
    }

    if (formData) {
      const s = (val: any) => (typeof val === "string" ? val : val?.value || "");

      if (formData.title) setTitle(s(formData.title));
      if (formData.subtitle) setSubtitle(s(formData.subtitle));
      if (formData.fullName) setFullName(s(formData.fullName));
      if (formData.email) setEmail(s(formData.email));
      if (formData.phone) setPhone(s(formData.phone));
      if (formData.linkedin) setLinkedin(s(formData.linkedin));
      if (formData.propertyName) setPropertyName(s(formData.propertyName));
      if (formData.description) setDescription(s(formData.description));
      if (formData.amount) setAmount(s(formData.amount));
      if (formData.mlsNumber) setMlsNumber(s(formData.mlsNumber));
      if (formData.siteInfluences) setSiteInfluences(s(formData.siteInfluences));
      if (formData.grossTaxes) setGrossTaxes(s(formData.grossTaxes));
      if (formData.featuresIncluded) setFeaturesIncluded(s(formData.featuresIncluded));
      if (formData.outdoorAreas) setOutdoorAreas(s(formData.outdoorAreas));

      if (formData.images) {
        setImages((prev) => ({ ...prev, ...(formData.images as typeof images) }));
      }
      if (formData.imageScales) {
        setScale((prev) => ({ ...prev, ...(formData.imageScales as typeof scale) }));
      }
      if (formData.imagePositions) {
        setPosition((prev) => ({ ...prev, ...(formData.imagePositions as typeof position) }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderData]);

  // Update context when local state changes
  useEffect(() => {
    updateFormData({
      title,
      subtitle,
      fullName,
      email,
      phone,
      linkedin,
      propertyName,
      description,
      amount,
      mlsNumber,
      siteInfluences,
      grossTaxes,
      featuresIncluded,
      outdoorAreas,
      images,
      imageScales: scale,
      imagePositions: position,
      fieldPositions,
      deletedDetailFields,
      deletedStandardFieldIds,
    } as any);
  }, [
    title, subtitle, fullName, email, phone, linkedin, propertyName,
    description, amount, mlsNumber, siteInfluences, grossTaxes,
    featuresIncluded, outdoorAreas, images, scale, position,
    fieldPositions, deletedDetailFields, deletedStandardFieldIds, updateFormData
  ]);

  // --- Deletion & Restoration Handlers ---
  const removeStandardField = (
    id: string,
    titleLabel: string,
    value: string,
    section: string,
    style?: TextStyle,
  ) => {
    setDeletedStandardFieldIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setDeletedDetailFields((prev) => [
      ...prev.filter((item) => item.id !== id),
      {
        id,
        title: titleLabel,
        value,
        section,
        style,
        column: "left",
        index: prev.length,
      } as DeletedDetailFieldItem,
    ]);
  };

  const restoreDetailField = useCallback((id: string) => {
    setDeletedStandardFieldIds((prev) => prev.filter((item) => item !== id));
    setDeletedDetailFields((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const restoreAllDetailFields = useCallback(() => {
    setDeletedStandardFieldIds([]);
    setDeletedDetailFields([]);
  }, []);

  useEffect(() => {
    setRestoreDetailFieldHandler?.(restoreDetailField);
    setRestoreAllDetailFieldsHandler?.(restoreAllDetailFields);
    return () => {
      setRestoreDetailFieldHandler?.(null);
      setRestoreAllDetailFieldsHandler?.(null);
    };
  }, [restoreDetailField, restoreAllDetailFields, setRestoreDetailFieldHandler, setRestoreAllDetailFieldsHandler]);

  // --- Handlers ---
  const handleMouseDown = (key: keyof typeof images, e: React.MouseEvent) => {
    if (e.altKey) return;
    setActiveSlot(key);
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

  const handleMouseUp = (key: keyof typeof images) => setDragging((prev) => ({ ...prev, [key]: false }));
  const handleMouseLeave = (key: keyof typeof images) => setDragging((prev) => ({ ...prev, [key]: false }));

  const handleZoom = (key: keyof typeof images, direction: "in" | "out") => {
    setScale((prev) => {
      const newScale = direction === "in" ? prev[key] + 0.1 : prev[key] - 0.1;
      return { ...prev, [key]: Math.min(Math.max(newScale, 0.1), 5) };
    });
  };

  const handleRotate = (key: keyof typeof images) => {
    setRotation((prev) => ({ ...prev, [key]: (prev[key] + 90) % 360 }));
  };

  const handleDelete = (key: keyof typeof images, refObj: React.RefObject<HTMLInputElement | null>) => {
    setDeletedImageSlots((prev) => (prev.includes(String(key)) ? prev : [...prev, String(key)]));
    setImages((prev) => ({ ...prev, [key]: null }));
    setScale((prev) => ({ ...prev, [key]: 1 }));
    setPosition((prev) => ({ ...prev, [key]: { x: 0, y: 0 } }));
    setRotation((prev) => ({ ...prev, [key]: 0 }));
    if (refObj.current) refObj.current.value = "";
  };

  const handleImageChange = (key: keyof typeof images, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setDeletedImageSlots((prev) => prev.filter((s) => s !== String(key)));
      setImages((prev) => ({ ...prev, [key]: URL.createObjectURL(e.target.files![0]) }));
    }
  };

  const handleImageSourceSelect = (source: "local" | "gallery") => {
    setShowImageSourceModal(false);

    if (source === "local") {
      switch (currentImageSlot) {
        case "image1": fileInputRef1.current?.click(); break;
        case "image2": fileInputRef2.current?.click(); break;
        case "image3": fileInputRef3.current?.click(); break;
        case "image4": fileInputRef4.current?.click(); break;
        case "image5": fileInputRef5.current?.click(); break;
        case "image6": fileInputRef6.current?.click(); break;
        case "image7": fileInputRef7.current?.click(); break;
        case "image8": fileInputRef8.current?.click(); break;
        case "image9": fileInputRef9.current?.click(); break;
        case "image10": fileInputRef10.current?.click(); break;
        case "image11": fileInputRef11.current?.click(); break;
        case "image12": fileInputRef12.current?.click(); break;
        case "image13": fileInputRef13.current?.click(); break;
        case "image14": fileInputRef14.current?.click(); break;
        case "image15": fileInputRef15.current?.click(); break;
        case "image16": fileInputRef16.current?.click(); break;
        case "image17": fileInputRef17.current?.click(); break;
        case "image18": fileInputRef18.current?.click(); break;
        default: break;
      }
    } else if (source === "gallery") {
      setShowGallery(true);
    }
  };

  const handleGalleryImageSelect = (imageUrl: string) => {
    if (!currentImageSlot) return;
    setDeletedImageSlots((prev) => prev.filter((s) => s !== currentImageSlot));
    setImages((prev) => ({ ...prev, [currentImageSlot]: imageUrl }));
    setShowGallery(false);
    setCurrentImageSlot(null);
  };

  const openImageSourceModal = (imageSlot: string) => {
    setCurrentImageSlot(imageSlot);
    setShowGallery(true);
  };

  // Expose methods to parent component via ref
  useImperativeHandle(ref, () => ({
    exportToPayload: async () => {
      const mergedStyles: Record<string, TextStyle> = {
        ...DEFAULT_FIELD_STYLES,
        ...fieldStyles,
      };
      const payload = await featureSheetService.buildPayload({
        orderUuid: orderData?.uuid || "",
        templateKey: "BCFPStandard2",
        uploadedBy: "admin",
        type: "template",
        primaryColor: "#9A1F2F",

        offeredAtPrice: { value: title, style: mergedStyles.title },
        realtorTitle: { value: subtitle, style: mergedStyles.subtitle },
        realtorName: { value: fullName, style: mergedStyles.fullName },
        emailLink: { value: email, style: mergedStyles.email },
        propertyNotesTitle: { value: propertyName, style: mergedStyles.propertyName },
        propertyNotesDescription: { value: description, style: mergedStyles.description },
        expandedDetail1Title: "Site Influences",
        expandedDetail1Description: { value: siteInfluences, style: mergedStyles.siteInfluences },
        expandedDetail2Title: "Gross Taxes",
        expandedDetail2Description: { value: grossTaxes, style: mergedStyles.grossTaxes },
        keyHighlightLabel: "Features Included",
        keyHighlights: featuresIncluded ? featuresIncluded.split("\n").filter(Boolean) : [],
        otherDetails: {
          amount: { value: amount, style: mergedStyles.amount },
          mlsNumber: { value: mlsNumber, style: mergedStyles.mlsNumber },
          outdoorAreas: { value: outdoorAreas, style: mergedStyles.outdoorAreas },
          featuresIncluded: { value: featuresIncluded, style: mergedStyles.featuresIncluded },
          _fieldStyles: mergedStyles,
          _fieldPositions: fieldPositions,
          fieldPositions,
          _lockedSections: lockedSections,
          _deletedDetailFields: deletedDetailFields,
          _deletedStandardFieldIds: deletedStandardFieldIds,
          processingSlots,
          deletedImageSlots,
        },
        images,
        deletedImageSlots,
        imageScales: scale,
        imagePositions: position,
        imageRotations: rotation,
        fieldPositions,
        fieldStyles: mergedStyles,
      } as any);

      (payload as any).fieldPositions = fieldPositions;
      (payload as any).fieldStyles = mergedStyles;
      (payload as any).deletedImageSlots = deletedImageSlots;
      if (payload.content) {
        (payload.content as any).deletedImageSlots = deletedImageSlots;
        (payload.content as any).fieldStyles = mergedStyles;
        (payload.content as any).fieldPositions = fieldPositions;
        if ((payload.content as any).otherDetails) {
          (payload.content as any).otherDetails.fieldStyles = mergedStyles;
          (payload.content as any).otherDetails.fieldPositions = fieldPositions;
        }
      }

      return payload;
    },

    importFromPayload: (payload: FeatureSheetResponse) => {
      const state = featureSheetService.parsePayloadToState(payload);
      const s = (val: any) => (typeof val === "string" ? val : val?.value || "");

      if (state.offeredAtPrice) setTitle(s(state.offeredAtPrice));
      if (state.realtorTitle) setSubtitle(s(state.realtorTitle));
      if (state.realtorName) setFullName(s(state.realtorName));
      if (state.emailLink) setEmail(s(state.emailLink));
      if (state.propertyNotesTitle) setPropertyName(s(state.propertyNotesTitle));
      if (state.propertyNotesDescription) setDescription(s(state.propertyNotesDescription));
      if (state.expandedDetail1Description) setSiteInfluences(s(state.expandedDetail1Description));
      if (state.expandedDetail2Description) setGrossTaxes(s(state.expandedDetail2Description));
      if (state.keyHighlights) setFeaturesIncluded(state.keyHighlights.join("\n"));
      if (state.amount) setAmount(s(state.amount));
      if (state.mlsNumber) setMlsNumber(s(state.mlsNumber));

      const styles: Record<string, TextStyle> = {};
      const c = payload.content;
      const od = (c.otherDetails || {}) as Record<string, any>;

      if (od?.outdoorAreas) setOutdoorAreas(s(od.outdoorAreas));
      else if ((state as any).outdoorAreas) setOutdoorAreas(s((state as any).outdoorAreas));

      if ((c.offeredAtPrice as StyledTextField)?.style) styles.title = (c.offeredAtPrice as StyledTextField).style;
      if ((c.realtorTitle as StyledTextField)?.style) styles.subtitle = (c.realtorTitle as StyledTextField).style;
      if ((c.realtorName as StyledTextField)?.style) styles.fullName = (c.realtorName as StyledTextField).style;
      if ((c.emailLink as StyledTextField)?.style) styles.email = (c.emailLink as StyledTextField).style;
      if ((c.propertyNotesTitle as StyledTextField)?.style) styles.propertyName = (c.propertyNotesTitle as StyledTextField).style;
      if ((c.propertyNotesDescription as StyledTextField)?.style) styles.description = (c.propertyNotesDescription as StyledTextField).style;
      if ((c.expandedDetail1Description as StyledTextField)?.style) styles.siteInfluences = (c.expandedDetail1Description as StyledTextField).style;
      if ((c.expandedDetail2Description as StyledTextField)?.style) styles.grossTaxes = (c.expandedDetail2Description as StyledTextField).style;

      if (od?.amount?.style) styles.amount = od.amount.style;
      if (od?.mlsNumber?.style) styles.mlsNumber = od.mlsNumber.style;
      if (od?.outdoorAreas?.style) styles.outdoorAreas = od.outdoorAreas.style;
      if (od?.featuresIncluded?.style) styles.featuresIncluded = od.featuresIncluded.style;

      const savedFieldStyles =
        (state as any).fieldStyles ||
        (payload as any).fieldStyles ||
        (c as any).fieldStyles ||
        od?._fieldStyles ||
        od?.fieldStyles;
      if (savedFieldStyles && typeof savedFieldStyles === "object") {
        Object.assign(styles, savedFieldStyles);
      }

      setFieldStyles((prev) => ({ ...prev, ...styles }));

      const savedPositions =
        (state as any).fieldPositions ||
        (payload as any).fieldPositions ||
        (c as any).fieldPositions ||
        od?._fieldPositions ||
        od?.fieldPositions;
      if (savedPositions) setFieldPositions(savedPositions);

      if (od?._lockedSections) setLockedSections(od._lockedSections);
      if (Array.isArray(od?._deletedDetailFields)) setDeletedDetailFields(od._deletedDetailFields);
      if (Array.isArray(od?._deletedStandardFieldIds)) setDeletedStandardFieldIds(od._deletedStandardFieldIds);

      const sDeleted: string[] =
        (state as any).deletedImageSlots ||
        (payload as any).deletedImageSlots ||
        (c as any)?.deletedImageSlots ||
        od?.deletedImageSlots ||
        deletedImageSlots ||
        [];
      if (
        (state as any).deletedImageSlots ||
        (payload as any).deletedImageSlots ||
        (c as any)?.deletedImageSlots ||
        od?.deletedImageSlots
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

      if (state.images) {
        const sProcessing =
          (state as any).processingSlots ||
          (payload as any).processingSlots ||
          od?.processingSlots ||
          {};
        setProcessingSlots(sProcessing);
        setImages((prev) =>
          featureSheetService.mergeResolvedImages(
            prev,
            {
              ...(state.images as any),
              image1: (state.images as any).image1 || prev.image1 || defaultAgentLogo,
            },
            sProcessing,
            sDeleted,
          ) as typeof images,
        );
      } else if (defaultAgentLogo) {
        setImages((prev) => ({
          ...prev,
          image1: prev.image1 || defaultAgentLogo,
        }));
      }

      if (state.imageScales) setScale((prev) => ({ ...prev, ...(state.imageScales as typeof scale) }));
      if (state.imagePositions) setPosition((prev) => ({ ...prev, ...(state.imagePositions as typeof position) }));
      if ((state as any).imageRotations) setRotation((prev) => ({ ...prev, ...((state as any).imageRotations as typeof rotation) }));
    },
  }));

  const renderImageSlot = (
    key: keyof typeof images,
    fileRef: React.RefObject<HTMLInputElement | null>,
    options?: { smallControls?: boolean; isLogoSlot?: boolean },
  ) => {
    const small = options?.smallControls ?? false;
    const isVisible = hoveredSlot === key || activeSlot === key || dragging[key];
    return (
      <div
        data-image-slot="true"
        data-logo-slot={options?.isLogoSlot ? "true" : undefined}
        className="w-full h-full relative overflow-hidden flex items-center justify-center z-30 group"
        onMouseEnter={() => setHoveredSlot(key)}
        onMouseLeave={() => {
          setHoveredSlot(null);
          handleMouseLeave(key);
        }}
        onMouseMove={(e) => handleMouseMove(key, e)}
        onMouseUp={() => handleMouseUp(key)}
      >
        <BoxIndicator isVisible={isVisible} />
        {images[key] ? (
          <>
            <div
              className="w-full h-full cursor-grab active:cursor-grabbing"
              onMouseDown={(e) => handleMouseDown(key, e)}
            >
              <ImageEditor
                src={images[key]!}
                scale={scale[key]}
                position={position[key]}
                rotation={rotation[key]}
                objectFit="cover"
                isProcessing={processingSlots[key]}
              />
            </div>

            {/* Zoom Controls */}
            <div
              data-html2canvas-ignore="true"
              className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto z-40"
            >
              <button
                type="button"
                onClick={() => handleZoom(key, "in")}
                className={`bg-white ${small ? "p-1" : "p-2"} rounded-full shadow hover:bg-gray-100`}
                title="Zoom In"
              >
                <ZoomIn className={`${small ? "w-3 h-3" : "w-4 h-4"} text-gray-700`} />
              </button>
              <button
                type="button"
                onClick={() => handleZoom(key, "out")}
                className={`bg-white ${small ? "p-1" : "p-2"} rounded-full shadow hover:bg-gray-100`}
                title="Zoom Out"
              >
                <ZoomOut className={`${small ? "w-3 h-3" : "w-4 h-4"} text-gray-700`} />
              </button>
            </div>

            {/* Rotate */}
            <button
              type="button"
              data-html2canvas-ignore="true"
              onClick={() => handleRotate(key)}
              className="absolute top-2 right-[72px] bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden z-40"
              title="Rotate image"
            >
              <RotateCw className={`${small ? "w-3 h-3" : "w-4 h-4"} text-gray-700`} />
            </button>

            {/* Edit */}
            <button
              type="button"
              data-html2canvas-ignore="true"
              onClick={() => openImageSourceModal(key)}
              className="absolute top-2 right-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto z-40"
              title="Edit image"
            >
              <Pencil className="w-4 h-4 text-gray-700" />
            </button>

            {/* Delete */}
            <button
              type="button"
              data-html2canvas-ignore="true"
              onClick={() => handleDelete(key, fileRef)}
              className="absolute top-2 right-2 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto z-40"
              title="Delete image"
            >
              <Trash className="w-4 h-4 text-red-500" />
            </button>
          </>
        ) : (
          <div
            onClick={() => openImageSourceModal(key)}
            className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
          >
            Select Image
          </div>
        )}
        <input
          type="file"
          accept="image/*"
          ref={fileRef}
          onChange={(e) => handleImageChange(key, e)}
          className="hidden"
        />
      </div>
    );
  };

  return (
    <>
      {showImageSourceModal && (
        <ImageSourceModal
          onClose={() => setShowImageSourceModal(false)}
          onSelectSource={handleImageSourceSelect}
        />
      )}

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

      <div className="w-full flex flex-col items-center justify-center font-alexandria py-8 gap-0">
        {/* PAGE 1 banner */}
        <div
          className="w-full flex items-center justify-center my-8"
          data-html2canvas-ignore="true"
        >
          <div className="h-[1px] bg-gray-300 flex-1"></div>
          <span className="text-gray-400 font-medium tracking-widest text-sm px-4 select-none">
            PAGE 1
          </span>
          <div className="h-[1px] bg-gray-300 flex-1"></div>
        </div>

        {/* pdf-page 1 */}
        <div
          className="flex flex-col pdf-page bg-white shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
          style={{
            width: showBleed ? "17.25in" : "17in",
            height: showBleed ? "11.25in" : "11in",
            zoom: 0.55,
            margin: "0 auto",
            marginBottom: "40px",
          }}
        >
          <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
            <div data-safezone-container="true" className="relative flex flex-col h-full w-full">
              {/* Top Bar with Header Image */}
              <div className="bg-[#9A1F2F] group relative h-[100px] md:h-[100px] justify-center w-full flex flex-col md:flex-row items-center px-5 py-5 md:py-0 overflow-hidden">
                <div className="w-[200px] h-full relative overflow-hidden">
                  {renderImageSlot("image1", fileInputRef1, { isLogoSlot: true })}
                </div>
              </div>

              {/* Top 2 Photos Section */}
              <div className="flex items-stretch min-h-[400px] flex-1">
                <div className="w-1/2 relative overflow-hidden">
                  {renderImageSlot("image2", fileInputRef2)}
                </div>
                <div className="w-1/2 relative overflow-hidden">
                  {renderImageSlot("image3", fileInputRef3)}
                </div>
              </div>

              <hr className="border-0 bg-[#a05067] h-3 m-0" />

              {/* Middle Section: 3 Thumbnails Left + Title/Subtitle Right */}
              <div className="bg-[#851A2F] min-h-[200px] h-auto justify-center w-full flex md:flex-row items-center py-5 md:py-0 relative">
                <div className="flex gap-5 w-1/2 px-14 h-[160px]">
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image4", fileInputRef4, { smallControls: true })}
                  </div>
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image5", fileInputRef5, { smallControls: true })}
                  </div>
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image6", fileInputRef6, { smallControls: true })}
                  </div>
                </div>

                <div className="w-1/2 text-white leading-[1.2] text-center relative px-4">
                  <button
                    type="button"
                    data-html2canvas-ignore="true"
                    onClick={() => toggleSectionLock("header")}
                    className="absolute top-0 right-2 p-1 rounded bg-white/10 hover:bg-white/20 text-white/80 z-30"
                    title={lockedSections.header ? "Unlock Header Fields" : "Lock Header Fields"}
                  >
                    {lockedSections.header ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  {!deletedStandardFieldIds.includes("title") && (
                    <DraggableBox
                      id="title"
                      position={fieldPositions.title}
                      onPositionChange={updateFieldPosition}
                      label="Property Title"
                      zoom={0.55}
                      disabled={lockedSections.header}
                      onDelete={() => removeStandardField("title", "Property Title", title, "Page 1 - Header", fieldStyles.title)}
                      deleteTitle="Remove Property Title"
                    >
                      <StyledInput
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        onChangeStyle={(s) => updateFieldStyle("title", s)}
                        inputStyle={fieldStyles.title}
                        className="font-semibold text-[48px] min-h-[55px] h-auto leading-[1.2] bg-transparent text-center w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                        placeholder="Enter Title"
                      />
                    </DraggableBox>
                  )}
                  {!deletedStandardFieldIds.includes("subtitle") && (
                    <DraggableBox
                      id="subtitle"
                      position={fieldPositions.subtitle}
                      onPositionChange={updateFieldPosition}
                      label="City / Subtitle"
                      zoom={0.55}
                      disabled={lockedSections.header}
                      onDelete={() => removeStandardField("subtitle", "City / Subtitle", subtitle, "Page 1 - Header", fieldStyles.subtitle)}
                      deleteTitle="Remove City / Subtitle"
                    >
                      <StyledInput
                        value={subtitle}
                        onChange={(e) => setSubtitle(e.target.value)}
                        onChangeStyle={(s) => updateFieldStyle("subtitle", s)}
                        inputStyle={fieldStyles.subtitle}
                        className="font-semibold text-[28px] min-h-[40px] h-auto leading-[1.2] bg-transparent text-center w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                        placeholder="Enter Subtitle"
                      />
                    </DraggableBox>
                  )}
                </div>
              </div>

              <hr className="border-0 bg-[#fff] h-3 m-0" />

              {/* Bottom Footer Section */}
              <div className="bg-[#601730] min-h-[150px] h-auto justify-center w-full flex md:flex-row items-center py-2 md:py-0 relative">
                <div className="w-1/2 text-white leading-[1.2] text-center px-12 relative">
                  <button
                    type="button"
                    data-html2canvas-ignore="true"
                    onClick={() => toggleSectionLock("contact")}
                    className="absolute -top-1 right-2 p-1 rounded bg-white/10 hover:bg-white/20 text-white/80 z-30"
                    title={lockedSections.contact ? "Unlock Contact Fields" : "Lock Contact Fields"}
                  >
                    {lockedSections.contact ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <div>
                    <div className="font-semibold text-[20px] flex gap-3 items-center">
                      {!deletedStandardFieldIds.includes("fullName") && (
                        <div className="w-full">
                          <DraggableBox
                            id="fullName"
                            position={fieldPositions.fullName}
                            onPositionChange={updateFieldPosition}
                            label="Agent Name"
                            zoom={0.55}
                            disabled={lockedSections.contact}
                            onDelete={() => removeStandardField("fullName", "Agent Name", fullName, "Page 1 - Contact", fieldStyles.fullName)}
                            deleteTitle="Remove Agent Name"
                          >
                            <StyledInput
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              onChangeStyle={(s) => updateFieldStyle("fullName", s)}
                              inputStyle={fieldStyles.fullName}
                              className="text-[28px] min-h-[30px] h-auto leading-[1.2] bg-transparent text-right w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                              placeholder="Enter full name"
                            />
                          </DraggableBox>
                        </div>
                      )}
                      {!deletedStandardFieldIds.includes("propertyName") && (
                        <div className="w-full">
                          <DraggableBox
                            id="propertyName"
                            position={fieldPositions.propertyName}
                            onPositionChange={updateFieldPosition}
                            label="Brokerage"
                            zoom={0.55}
                            disabled={lockedSections.contact}
                            onDelete={() => removeStandardField("propertyName", "Brokerage", propertyName, "Page 1 - Contact", fieldStyles.propertyName)}
                            deleteTitle="Remove Brokerage"
                          >
                            <StyledInput
                              value={propertyName}
                              onChange={(e) => setPropertyName(e.target.value)}
                              onChangeStyle={(s) => updateFieldStyle("propertyName", s)}
                              inputStyle={fieldStyles.propertyName}
                              className="text-[16px] min-h-[30px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[200]"
                              placeholder="RE/MAX City Realty"
                            />
                          </DraggableBox>
                        </div>
                      )}
                    </div>
                    <div className="font-semibold text-[20px] flex gap-1 items-center">
                      {!deletedStandardFieldIds.includes("amount") && (
                        <div className="w-full">
                          <DraggableBox
                            id="amount"
                            position={fieldPositions.amount}
                            onPositionChange={updateFieldPosition}
                            label="Price"
                            zoom={0.55}
                            disabled={lockedSections.contact}
                            onDelete={() => removeStandardField("amount", "Price", amount, "Page 1 - Contact", fieldStyles.amount)}
                            deleteTitle="Remove Price"
                          >
                            <StyledInput
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              onChangeStyle={(s) => updateFieldStyle("amount", s)}
                              inputStyle={fieldStyles.amount}
                              className="font-semibold text-[16px] min-h-[30px] h-auto leading-[1.2] bg-transparent text-right w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                              placeholder="Enter amount"
                            />
                          </DraggableBox>
                        </div>
                      )}
                      {!deletedStandardFieldIds.includes("email") && (
                        <div className="w-full">
                          <DraggableBox
                            id="email"
                            position={fieldPositions.email}
                            onPositionChange={updateFieldPosition}
                            label="Email"
                            zoom={0.55}
                            disabled={lockedSections.contact}
                            onDelete={() => removeStandardField("email", "Email", email, "Page 1 - Contact", fieldStyles.email)}
                            deleteTitle="Remove Email"
                          >
                            <StyledInput
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              onChangeStyle={(s) => updateFieldStyle("email", s)}
                              inputStyle={fieldStyles.email}
                              className="font-thin text-[16px] min-h-[30px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[200]"
                              placeholder="Enter email here"
                            />
                          </DraggableBox>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-center mt-3 font-thin flex">
                    <span className="text-[8px]">
                      All information deemed reliable but not guaranteed and should
                      be independently verified. All properties are subject to prior
                      sale, change or withdrawal. Neither listing broker(s) nor BC
                      Floorplans shall be responsible for any typographical errors,
                      misinformation, misprints and shall be held totally harmless.{" "}
                    </span>
                    <span className="flex">
                      <House className="w-4 h-4" />
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 8 8"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M1.07208 6.90507H1.20908C1.29908 6.90507 1.36508 6.90507 1.41708 6.95207C1.46108 6.99307 1.48508 7.04807 1.48508 7.11207C1.48508 7.22007 1.40508 7.30107 1.28408 7.30107H1.19308L1.47508 7.75507H1.58608L1.35708 7.38907C1.48808 7.37607 1.58608 7.25507 1.58608 7.11207C1.58608 7.01407 1.53908 6.91807 1.46108 6.86707C1.39608 6.81707 1.32508 6.81007 1.23408 6.81007H0.981079V7.75507H1.07208V6.90507Z"
                          fill="white"
                        />
                        <path
                          d="M1.93073 6.81015V7.75415H2.41973V7.66515H2.02373V7.32915H2.41973V7.23415H2.02373V6.90415H2.41973V6.81015H1.93073Z"
                          fill="white"
                        />
                        <path
                          d="M3.04311 6.81015L2.67511 7.75415H2.77411L2.88611 7.45715H3.30711L3.42011 7.75415H3.51911L3.15411 6.81015H3.04311ZM3.09611 6.89915L3.27511 7.37315H2.92011L3.09611 6.89915Z"
                          fill="white"
                        />
                        <path
                          d="M3.7901 6.81015V7.75415H4.2151V7.66515H3.8821V6.81015H3.7901Z"
                          fill="white"
                        />
                        <path
                          d="M4.39758 6.81015V6.90415H4.58758V7.75415H4.67958V6.90415H4.86958V6.81015H4.39758Z"
                          fill="white"
                        />
                        <path
                          d="M5.06702 7.27662C5.06702 7.56062 5.27402 7.77362 5.54502 7.77362C5.68702 7.77362 5.80902 7.71862 5.90602 7.61262C5.99002 7.52262 6.03102 7.41062 6.03102 7.27662C6.03102 7.14462 5.98202 7.02362 5.88502 6.93162C5.79302 6.83962 5.68002 6.79162 5.54802 6.79162C5.41702 6.79162 5.30602 6.83962 5.21402 6.92862C5.11902 7.02362 5.06702 7.14462 5.06702 7.27662ZM5.16202 7.27662C5.16202 7.16162 5.22002 7.04762 5.30702 6.97162C5.37602 6.91262 5.45902 6.88262 5.54502 6.88262C5.76502 6.88262 5.93702 7.06462 5.93702 7.27662C5.93702 7.50762 5.76502 7.68462 5.55402 7.68462C5.33602 7.68462 5.16202 7.51362 5.16202 7.27662Z"
                          fill="white"
                        />
                        <path
                          d="M6.43873 6.90507H6.57373C6.66173 6.90507 6.72973 6.90507 6.77973 6.95207C6.82773 6.99307 6.84873 7.04807 6.84873 7.11207C6.84873 7.22007 6.76873 7.30107 6.64773 7.30107H6.55773L6.83973 7.75507H6.94873L6.71973 7.38907C6.85373 7.37607 6.94873 7.25507 6.94873 7.11207C6.94873 7.01407 6.90173 6.91807 6.82773 6.86707C6.75973 6.81707 6.68873 6.81007 6.60073 6.81007H6.34473V7.75507H6.43873V6.90507Z"
                          fill="white"
                        />
                        <path
                          d="M0.880005 6.474H6.89398V0.460997H0.880005V6.474ZM4.07703 1.183H4.74799C5.36499 1.245 5.81501 1.728 5.80701 2.328C5.80201 2.92 5.35999 3.386 4.74799 3.449H4.07703V1.183ZM3.42798 5.714H1.73199V1.178H3.42798V5.714ZM4.07703 5.724V3.467L6.427 5.724H4.07703Z"
                          fill="white"
                        />
                        <path
                          d="M7.07922 6.6356C7.03422 6.6356 6.99122 6.6546 6.96222 6.6886C6.92922 6.7186 6.91022 6.7646 6.91022 6.8076C6.91022 6.8516 6.92722 6.8956 6.96222 6.9276C6.99122 6.9616 7.03422 6.9776 7.07922 6.9776C7.12522 6.9776 7.16922 6.9616 7.20322 6.9276C7.23322 6.8956 7.25122 6.8546 7.25122 6.8076C7.25122 6.7626 7.23322 6.7186 7.20322 6.6886C7.16922 6.6546 7.12722 6.6356 7.07922 6.6356ZM7.23322 6.8076C7.23322 6.8516 7.21822 6.8856 7.19022 6.9156C7.15922 6.9436 7.11922 6.9586 7.07922 6.9586C7.03922 6.9586 7.00322 6.9436 6.97422 6.9156C6.94422 6.8856 6.92922 6.8466 6.92922 6.8076C6.92922 6.7696 6.94422 6.7286 6.97422 6.6976C7.00322 6.6706 7.03822 6.6546 7.07922 6.6546C7.12122 6.6546 7.15922 6.6706 7.19022 6.7016C7.21622 6.7286 7.23322 6.7656 7.23322 6.8076ZM7.08722 6.7066H7.01222V6.9016H7.04322V6.8156H7.08822L7.13122 6.9016H7.16522L7.11922 6.8106C7.15022 6.8076 7.16722 6.7896 7.16722 6.7626C7.16722 6.7236 7.14122 6.7066 7.08722 6.7066ZM7.07922 6.7256C7.11822 6.7256 7.13822 6.7366 7.13822 6.7646C7.13822 6.7896 7.11822 6.7976 7.07922 6.7976H7.04322V6.7256H7.07922Z"
                          fill="white"
                        />
                      </svg>
                    </span>
                  </div>
                </div>
                <div className="flex gap-5 w-1/2 px-14"></div>
              </div>
            </div>
          </SafeZoneWrapper>
        </div>

        {/* PAGE 2 banner */}
        <div
          className="w-full flex items-center justify-center my-8"
          data-html2canvas-ignore="true"
        >
          <div className="h-[1px] bg-gray-300 flex-1"></div>
          <span className="text-gray-400 font-medium tracking-widest text-sm px-4 select-none">
            PAGE 2
          </span>
          <div className="h-[1px] bg-gray-300 flex-1"></div>
        </div>

        {/* pdf-page 2 */}
        <div
          className="flex flex-col pdf-page bg-white shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
          style={{
            width: showBleed ? "17.25in" : "17in",
            height: showBleed ? "11.25in" : "11in",
            zoom: 0.55,
            margin: "0 auto",
            marginBottom: "40px",
          }}
        >
          <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
            <div data-safezone-container="true" className="relative flex flex-col h-full w-full">
              {/* Top Photo Gallery Section */}
              <div className="bg-[#9A1F2F] justify-center w-full flex gap-7 items-center px-7 py-5 h-[550px]">
                {/* image7: Large Left Photo */}
                <div className="flex w-1/2 h-full relative overflow-hidden">
                  {renderImageSlot("image7", fileInputRef7)}
                </div>

                {/* Right Side: 2x2 Grid of Photos (image8, image9, image10, image11) */}
                <div className="w-1/2 grid grid-cols-2 gap-2 h-full">
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image8", fileInputRef8)}
                  </div>
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image9", fileInputRef9)}
                  </div>
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image10", fileInputRef10)}
                  </div>
                  <div className="w-full h-full relative overflow-hidden">
                    {renderImageSlot("image11", fileInputRef11)}
                  </div>
                </div>
              </div>

              <hr className="border-0 bg-[#fff] h-3 m-0" />

              {/* Bottom Content Section: Details Left + Featured Image Right */}
              <div className="bg-[#601730] flex-1 w-full flex gap-7 px-7 py-5 relative">
                {/* Left Text Section */}
                <div className="flex flex-col gap-3 w-1/2 text-white relative pointer-events-none">
                  <button
                    type="button"
                    data-html2canvas-ignore="true"
                    onClick={() => toggleSectionLock("details")}
                    className="pointer-events-auto self-end p-1 rounded bg-white/10 hover:bg-white/20 text-white/80 z-30"
                    title={lockedSections.details ? "Unlock Detail Fields" : "Lock Detail Fields"}
                  >
                    {lockedSections.details ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>

                  {!deletedStandardFieldIds.includes("description") && (
                    <div className="pointer-events-auto">
                      <DraggableBox
                        id="description"
                        position={fieldPositions.description}
                        onPositionChange={updateFieldPosition}
                        label="Description"
                        zoom={0.55}
                        disabled={lockedSections.details}
                        onDelete={() => removeStandardField("description", "Description", description, "Page 2 - Details", fieldStyles.description)}
                        deleteTitle="Remove Description"
                      >
                        <StyledInput
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          onChangeStyle={(s) => updateFieldStyle("description", s)}
                          inputStyle={fieldStyles.description}
                          className={`text-white rounded-[8px] p-2 placeholder-white font-thin leading-[1.2] text-left w-full min-h-[12rem] h-auto resize-none outline-none transition-colors duration-200
                        ${isFocused || !description
                              ? "bg-gray-100 bg-opacity-20"
                              : "bg-transparent"
                            }`}
                          placeholder="Enter details here"
                          onFocus={() => setIsFocused(true)}
                          onBlur={() => setIsFocused(false)}
                        />
                      </DraggableBox>
                    </div>
                  )}

                  <div className="flex gap-4">
                    {!deletedStandardFieldIds.includes("siteInfluences") && (
                      <div className="w-1/2 text-left pointer-events-auto">
                        <DraggableBox
                          id="siteInfluences"
                          position={fieldPositions.siteInfluences}
                          onPositionChange={updateFieldPosition}
                          label="Site Influences"
                          zoom={0.55}
                          disabled={lockedSections.details}
                          onDelete={() => removeStandardField("siteInfluences", "Site Influences", siteInfluences, "Page 2 - Details", fieldStyles.siteInfluences)}
                          deleteTitle="Remove Site Influences"
                        >
                          <div className="font-bold text-[14px]">SITE INFLUENCES:</div>
                          <StyledInput
                            value={siteInfluences}
                            onChange={(e) => setSiteInfluences(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("siteInfluences", s)}
                            inputStyle={fieldStyles.siteInfluences}
                            className="font-semibold text-[12px] leading-[1.2] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                            placeholder="Enter Site Influences Here"
                          />
                        </DraggableBox>
                      </div>
                    )}
                    {!deletedStandardFieldIds.includes("grossTaxes") && (
                      <div className="w-1/2 text-right pointer-events-auto">
                        <DraggableBox
                          id="grossTaxes"
                          position={fieldPositions.grossTaxes}
                          onPositionChange={updateFieldPosition}
                          label="Gross Taxes"
                          zoom={0.55}
                          disabled={lockedSections.details}
                          onDelete={() => removeStandardField("grossTaxes", "Gross Taxes", grossTaxes, "Page 2 - Details", fieldStyles.grossTaxes)}
                          deleteTitle="Remove Gross Taxes"
                        >
                          <div className="font-bold text-[14px]">GROSS TAXES:</div>
                          <StyledInput
                            value={grossTaxes}
                            onChange={(e) => setGrossTaxes(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("grossTaxes", s)}
                            inputStyle={fieldStyles.grossTaxes}
                            className="font-semibold text-[12px] leading-[1.2] h-auto bg-transparent text-right w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                            placeholder="Enter Gross Taxes Here"
                          />
                        </DraggableBox>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-4">
                    {!deletedStandardFieldIds.includes("featuresIncluded") && (
                      <div className="w-1/2 text-left pointer-events-auto">
                        <DraggableBox
                          id="featuresIncluded"
                          position={fieldPositions.featuresIncluded}
                          onPositionChange={updateFieldPosition}
                          label="Features Included"
                          zoom={0.55}
                          disabled={lockedSections.details}
                          onDelete={() => removeStandardField("featuresIncluded", "Features Included", featuresIncluded, "Page 2 - Details", fieldStyles.featuresIncluded)}
                          deleteTitle="Remove Features Included"
                        >
                          <div className="font-bold text-[14px]">FEATURES INCLUDED:</div>
                          <StyledInput
                            value={featuresIncluded}
                            onChange={(e) => setFeaturesIncluded(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("featuresIncluded", s)}
                            inputStyle={fieldStyles.featuresIncluded}
                            className="font-semibold text-[12px] leading-[1.2] h-auto bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                            placeholder="Enter Features Here"
                          />
                        </DraggableBox>
                      </div>
                    )}
                    {!deletedStandardFieldIds.includes("outdoorAreas") && (
                      <div className="w-1/2 text-right pointer-events-auto">
                        <DraggableBox
                          id="outdoorAreas"
                          position={fieldPositions.outdoorAreas}
                          onPositionChange={updateFieldPosition}
                          label="Outdoor Areas"
                          zoom={0.55}
                          disabled={lockedSections.details}
                          onDelete={() => removeStandardField("outdoorAreas", "Outdoor Areas", outdoorAreas, "Page 2 - Details", fieldStyles.outdoorAreas)}
                          deleteTitle="Remove Outdoor Areas"
                        >
                          <div className="font-bold text-[14px]">OUTDOOR AREAS:</div>
                          <StyledInput
                            value={outdoorAreas}
                            onChange={(e) => setOutdoorAreas(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("outdoorAreas", s)}
                            inputStyle={fieldStyles.outdoorAreas}
                            className="font-semibold text-[12px] leading-[1.2] h-auto bg-transparent text-right w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                            placeholder="Enter Outdoor Area Here"
                          />
                        </DraggableBox>
                      </div>
                    )}
                  </div>

                  <div className="flex">
                    <div className="w-1/2 text-left"></div>
                    {!deletedStandardFieldIds.includes("mlsNumber") && (
                      <div className="w-1/2 text-right pointer-events-auto">
                        <DraggableBox
                          id="mlsNumber"
                          position={fieldPositions.mlsNumber}
                          onPositionChange={updateFieldPosition}
                          label="MLS Number"
                          zoom={0.55}
                          disabled={lockedSections.details}
                          onDelete={() => removeStandardField("mlsNumber", "MLS Number", mlsNumber, "Page 2 - Details", fieldStyles.mlsNumber)}
                          deleteTitle="Remove MLS Number"
                        >
                          <StyledInput
                            value={mlsNumber}
                            onChange={(e) => setMlsNumber(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("mlsNumber", s)}
                            inputStyle={fieldStyles.mlsNumber}
                            className="font-semibold text-[14px] leading-[1.2] h-auto bg-transparent text-right w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[500]"
                            placeholder="Enter MLS number"
                          />
                        </DraggableBox>
                      </div>
                    )}
                  </div>
                </div>

                {/* image12: Right Featured Photo */}
                <div className="relative flex w-1/2">
                  {renderImageSlot("image12", fileInputRef12)}
                </div>
              </div>
            </div>
          </SafeZoneWrapper>
        </div>
      </div>
    </>
  );
});

BcfpStandard2.displayName = "BcfpStandard2";

export default BcfpStandard2;
