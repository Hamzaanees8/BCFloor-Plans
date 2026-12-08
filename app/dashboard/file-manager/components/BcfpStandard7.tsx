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
  PaintBucket,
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
  StyledTextField,
  DetailField,
} from "../types/featureSheetTypes";
import "../../../globals.css";
import StyledInput, { FontFolderProvider } from "./StyledInput";
import FileManagerGallery from "./fileManagerGallery";
import { useFileManagerContext } from "../FileManagerContext";
import SafeZoneWrapper from "./SafeZoneWrapper";
import DraggableBox from "./DraggableBox";
import { DeletedDetailFieldItem } from "./DeletedFieldsPanel";

export interface BcfpStandard7Ref {
  exportToPayload: () => Promise<FeatureSheetPayload>;
  importFromPayload: (payload: FeatureSheetResponse) => void;
}

interface BcfpStandard7Props {
  orderData: Order | null;
  showBleed?: boolean;
  showGuide?: boolean;
}

// ─── BoxIndicator ─────────────────────────────────────────────────────────────
// Renders a Canva-style 3.5px colored border indicator to indicate the bounds
// of an image container on hover, click (active), or drag.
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

// ─── DetailFieldRow ────────────────────────────────────────────────────────────
// Renders a single editable title + editable value input row.
interface DetailFieldRowProps {
  field: {
    id: string;
    title: string;
    value: string;
    style?: TextStyle;
    titleStyle?: TextStyle;
  };
  onTitleChange: (title: string) => void;
  onTitleStyleChange?: (style: TextStyle) => void;
  onValueChange: (value: string) => void;
  onStyleChange: (style: TextStyle) => void;
  onRemove?: () => void;
}

const DETAIL_VALUE_PLACEHOLDERS: Record<string, string> = {
  byLawRestrictions: "Pets Allowed w/Rest., Rentals Allowed",
  maintFees: "$000.00",
  maintFeesInclude:
    "Gardening, Garbage Pickup, Gas, Hot Water, Management, Recreation Facility, Other, Caretaker",
  featuresIncluded:
    "Clothes Washer/Dryer/Fridge/Stove/DW, Drapes/Window Coverings",
  siteInfluences:
    "Central Location, Golf Course Nearby, Recreation Nearby, Shopping Nearby",
  amenities: "Exercise Centre, Garden, In Suite Laundry, Sauna/Steam Room",
  view: "South & SW - Van Isl.",
};

const DetailFieldRow: React.FC<DetailFieldRowProps> = ({
  field,
  onTitleChange,
  onTitleStyleChange,
  onValueChange,
  onStyleChange,
}) => {
  const effectiveTitleStyle: TextStyle = {
    fontSize: field.titleStyle?.fontSize || "11px",
    fontWeight: field.titleStyle?.fontWeight || "normal",
    fontFamily: field.titleStyle?.fontFamily || "TrajanProRegular, serif",
    color: field.titleStyle?.color,
    textAlign: field.titleStyle?.textAlign,
  };

  const effectiveValueStyle: TextStyle = {
    fontSize: field.style?.fontSize || "10px",
    fontWeight: field.style?.fontWeight || "normal",
    fontFamily: field.style?.fontFamily || "GothicRegular, sans-serif",
    color: field.style?.color,
    textAlign: field.style?.textAlign,
  };

  return (
    <div className="relative flex flex-col gap-1">
      <div className="flex items-center gap-1 relative">
        <StyledInput
          value={field.title}
          onChange={(e) => onTitleChange(e.target.value)}
          onChangeStyle={onTitleStyleChange}
          inputStyle={effectiveTitleStyle}
          className="font-normal text-[#B3B394] text-[11px] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 uppercase"
          style={{ fontFamily: "TrajanProRegular, serif" }}
          placeholder="ENTER TITLE HERE"
        />
      </div>
      <StyledInput
        value={field.value}
        onChange={(e) => onValueChange(e.target.value)}
        onChangeStyle={onStyleChange}
        inputStyle={effectiveValueStyle}
        className="font-normal text-[10px] bg-transparent text-left w-full focus:outline-none border-none placeholder-[#2C2E35] placeholder:font-normal"
        style={{ fontFamily: "GothicRegular, sans-serif" }}
        placeholder={DETAIL_VALUE_PLACEHOLDERS[field.id] || "Enter details here"}
      />
    </div>
  );
};
// ──────────────────────────────────────────────────────────────────────────────

const DEFAULT_LEFT_DETAIL_FIELDS: DetailField[] = [
  { id: "byLawRestrictions", title: "BY-LAW RESTRICTIONS:", value: "" },
  { id: "maintFees", title: "MAINT. FEES:", value: "" },
  { id: "maintFeesInclude", title: "MAINT. FEES INCLUDE:", value: "" },
  { id: "featuresIncluded", title: "FEATURES INCLUDED:", value: "" },
];

const DEFAULT_RIGHT_DETAIL_FIELDS: DetailField[] = [
  { id: "siteInfluences", title: "SITE INFLUENCES:", value: "" },
  { id: "amenities", title: "AMENITIES:", value: "" },
  { id: "view", title: "VIEW:", value: "" },
];

const STANDARD_FIELD_IDS = new Set([
  "addressCode",
  "roadName",
  "cityLine",
  "contactName",
  "contactBrokerage",
  "contactPhone",
  "contactEmail",
  "contactDisclaimer",
  "printedByText",
  "priceAmount",
  "propertyDescription",
  "specBedroom",
  "specBathroom",
  "specSqft",
  "specBuiltYear",
]);

const BcfpStandard7 = forwardRef<BcfpStandard7Ref, BcfpStandard7Props>(
  ({ orderData, showBleed: propShowBleed, showGuide: propShowGuide }, ref) => {
    const {
      formData,
      updateFormData,
      setRestoreDetailFieldHandler,
      setRestoreAllDetailFieldsHandler,
    } = useFileManagerContext();

    // ── 1. Detail Fields ─────────────────────────────────────────────────────
    const [leftDetailFields, setLeftDetailFields] = useState<DetailField[]>(
      DEFAULT_LEFT_DETAIL_FIELDS,
    );
    const [rightDetailFields, setRightDetailFields] = useState<DetailField[]>(
      DEFAULT_RIGHT_DETAIL_FIELDS,
    );

    const updateDetailTitle = (id: string, title: string) => {
      setLeftDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, title } : f)),
      );
      setRightDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, title } : f)),
      );
    };

    const updateDetailValue = (id: string, value: string) => {
      setLeftDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, value } : f)),
      );
      setRightDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, value } : f)),
      );
    };

    const updateDetailStyle = (id: string, style: TextStyle) => {
      setLeftDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, style } : f)),
      );
      setRightDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, style } : f)),
      );
    };

    const updateDetailTitleStyle = (id: string, style: TextStyle) => {
      setLeftDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, titleStyle: style } : f)),
      );
      setRightDetailFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, titleStyle: style } : f)),
      );
    };

    // ── 2. Deletion & Restoration State ──────────────────────────────────────
    const [deletedDetailFields, setDeletedDetailFields] = useState<any[]>(
      formData.deletedDetailFields || [],
    );
    const [deletedStandardFieldIds, setDeletedStandardFieldIds] = useState<
      string[]
    >(formData.deletedStandardFieldIds || []);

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

    const removeDetailField = (id: string) => {
      const leftField = leftDetailFields.find((f) => f.id === id);
      if (leftField) {
        const newDeleted: DeletedDetailFieldItem[] = [
          ...deletedDetailFields.filter((f) => f.id !== id),
          {
            ...leftField,
            column: "left",
            section: "Page 3 - Left Column",
            deletedAt: Date.now(),
          },
        ];
        setDeletedDetailFields(newDeleted);
        updateFormData({ deletedDetailFields: newDeleted });
        setLeftDetailFields((prev) => prev.filter((f) => f.id !== id));
        return;
      }
      const rightField = rightDetailFields.find((f) => f.id === id);
      if (rightField) {
        const newDeleted: DeletedDetailFieldItem[] = [
          ...deletedDetailFields.filter((f) => f.id !== id),
          {
            ...rightField,
            column: "right",
            section: "Page 3 - Right Column",
            deletedAt: Date.now(),
          },
        ];
        setDeletedDetailFields(newDeleted);
        updateFormData({ deletedDetailFields: newDeleted });
        setRightDetailFields((prev) => prev.filter((f) => f.id !== id));
      }
    };

    const restoreDetailField = useCallback(
      (id: string) => {
        const isStandard =
          STANDARD_FIELD_IDS.has(id) || deletedStandardFieldIds.includes(id);
        if (isStandard) {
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
          return;
        }
        setDeletedDetailFields((prevDetail) => {
          const fieldToRestore = prevDetail.find((f) => f.id === id);
          if (!fieldToRestore) return prevDetail;
          const cleanField: DetailField = {
            id: fieldToRestore.id,
            title: fieldToRestore.title,
            value: fieldToRestore.value,
            style: fieldToRestore.style,
            titleStyle: fieldToRestore.titleStyle,
          };
          if (fieldToRestore.column === "right") {
            setRightDetailFields((prev) => [
              ...prev.filter((f) => f.id !== id),
              cleanField,
            ]);
          } else {
            setLeftDetailFields((prev) => [
              ...prev.filter((f) => f.id !== id),
              cleanField,
            ]);
          }
          const updated = prevDetail.filter((f) => f.id !== id);
          updateFormData({ deletedDetailFields: updated });
          return updated;
        });
      },
      [deletedStandardFieldIds, updateFormData],
    );

    const restoreAllDetailFields = useCallback(() => {
      setDeletedDetailFields((prevDetail) => {
        const leftRestored: DetailField[] = [];
        const rightRestored: DetailField[] = [];

        prevDetail.forEach((field) => {
          if (
            STANDARD_FIELD_IDS.has(field.id) ||
            deletedStandardFieldIds.includes(field.id)
          ) {
            return;
          }
          const cleanField: DetailField = {
            id: field.id,
            title: field.title,
            value: field.value,
            style: field.style,
            titleStyle: field.titleStyle,
          };
          if (field.column === "right") {
            rightRestored.push(cleanField);
          } else {
            leftRestored.push(cleanField);
          }
        });

        if (leftRestored.length > 0) {
          setLeftDetailFields((prev) => [...prev, ...leftRestored]);
        }
        if (rightRestored.length > 0) {
          setRightDetailFields((prev) => [...prev, ...rightRestored]);
        }
        setDeletedStandardFieldIds([]);
        updateFormData({
          deletedStandardFieldIds: [],
          deletedDetailFields: [],
        });
        return [];
      });
    }, [deletedStandardFieldIds, updateFormData]);

    // Register restore handlers with context
    useEffect(() => {
      if (setRestoreDetailFieldHandler) {
        setRestoreDetailFieldHandler(() => restoreDetailField);
      }
      if (setRestoreAllDetailFieldsHandler) {
        setRestoreAllDetailFieldsHandler(() => restoreAllDetailFields);
      }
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

    // ── 3. Text Fields ────────────────────────────────────────────────────────
    const [bedroom, setBedroom] = useState("");
    const [bathroom, setBathroom] = useState("");
    const [sqft, setSqft] = useState("");
    const [builtYear, setBuiltYear] = useState("");
    const [description, setDescription] = useState("");
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [propertyName, setPropertyName] = useState("");
    const [amount, setAmount] = useState("");
    const [number, setNumber] = useState("");
    const [addressCode, setAddressCode] = useState("");
    const [roadName, setRoadName] = useState("");
    const [cityLine, setCityLine] = useState("");

    // Editable labels
    const [contactLabel, setContactLabel] = useState("CONTACT:");
    const [phoneLabel, setPhoneLabel] = useState("Phone:");
    const [emailLabel, setEmailLabel] = useState("Email:");
    const [roadLabelBefore, setRoadLabelBefore] = useState("");
    const [roadLabelAfter, setRoadLabelAfter] = useState("");
    const [bedroomLabel, setBedroomLabel] = useState("BEDROOM |");
    const [bathroomLabel, setBathroomLabel] = useState("BATHROOM |");
    const [sqftLabel, setSqftLabel] = useState("SQ FT |");
    const [builtYearLabel, setBuiltYearLabel] = useState("BUILT IN");
    const [printedByText, setPrintedByText] = useState(
      "DESIGNED AND PRINTED BY BC FLOOR PLANS",
    );
    const [disclaimerText, setDisclaimerText] = useState(
      "All information deemed reliable but not guaranteed and should be independently verified. All properties are subject to prior sale, change or withdrawal. Neither listing broker(s) nor BC Floor Plans shall be responsible for any typographical errors, misinformation, misprints and shall be held totally harmless.",
    );

    // ── 4. Bleed & Guide ─────────────────────────────────────────────────────
    const [showBleedState] = useState(true);
    const [showGuideState] = useState(true);
    const showBleed =
      propShowBleed !== undefined ? propShowBleed : showBleedState;
    const showGuide =
      propShowGuide !== undefined ? propShowGuide : showGuideState;

    // ── 5. Styles, Positions, Locks ──────────────────────────────────────────
    const [fieldStyles, setFieldStyles] = useState<Record<string, TextStyle>>({
      amount: {
        fontSize: "28px",
        fontWeight: "500",
        fontFamily: "TrajanProRegular, serif",
        color: "#B3B394",
        textAlign: "left",
      },
      fullName: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "TrajanProRegular, serif",
        color: "#FFFFFF",
        textAlign: "left",
      },
      propertyName: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#000000",
        textAlign: "left",
      },
      number: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#000000",
        textAlign: "left",
      },
      email: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#000000",
        textAlign: "left",
      },
      contactLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "TrajanProRegular, serif",
        color: "#FFFFFF",
        textAlign: "left",
      },
      phoneLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#000000",
        textAlign: "left",
      },
      emailLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#000000",
        textAlign: "left",
      },
      addressCode: {
        fontSize: "28px",
        fontWeight: "300",
        fontFamily: "TrajanProRegular, serif",
        color: "#FFFFFF",
        textAlign: "left",
      },
      roadName: {
        fontSize: "28px",
        fontWeight: "300",
        fontFamily: "TrajanProRegular, serif",
        color: "#FFFFFF",
      },
      roadLabelBefore: {
        fontSize: "28px",
        fontWeight: "300",
        fontFamily: "TrajanProRegular, serif",
        color: "#FFFFFF",
      },
      roadLabelAfter: {
        fontSize: "28px",
        fontWeight: "300",
        fontFamily: "TrajanProRegular, serif",
        color: "#FFFFFF",
      },
      cityLine: {
        fontSize: "16px",
        fontWeight: "400",
        fontFamily: "Arial, sans-serif",
        color: "#FFFFFF",
        textAlign: "center",
      },
      description: {
        fontSize: "12px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
        color: "#FFFFFF",
        textAlign: "left",
        fontStyle: "normal",
      },
      bedroom: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      bedroomLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      bathroom: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      bathroomLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      sqft: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      sqftLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      builtYear: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      builtYearLabel: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
        color: "#FFFFFF",
      },
      printedByText: {
        fontSize: "15px",
        fontWeight: "700",
        color: "#FFFFFF",
      },
      disclaimerText: {
        fontSize: "10px",
        fontWeight: "700",
        color: "#FFFFFF",
      },
    });
    const [processingSlots, setProcessingSlots] = useState<
      Record<string, boolean>
    >({});
    const [deletedImageSlots, setDeletedImageSlots] = useState<string[]>([]);
    const hasImportedPayloadRef = useRef(false);

    interface ImageSettingOptions {
      showBg: boolean;
      showBorder: boolean;
      showShadow: boolean;
    }

    const [imageSettings, setImageSettings] = useState<
      Record<string, ImageSettingOptions>
    >(() => ({
      image2: { showBg: true, showBorder: true, showShadow: true },
      image8: { showBg: true, showBorder: true, showShadow: true },
      ...(((formData as any)?.imageSettings as Record<
        string,
        ImageSettingOptions
      >) || {}),
    }));

    const toggleImageSetting = (
      key: string,
      setting: keyof ImageSettingOptions,
    ) => {
      setImageSettings((prev) => {
        const current = prev[key] || {
          showBg: true,
          showBorder: true,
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

    const renderLogoStyleControls = (slotKey: "image2" | "image8") => {
      const settings = imageSettings[slotKey] || {
        showBg: true,
        showBorder: true,
        showShadow: true,
      };
      return (
        <div
          data-html2canvas-ignore="true"
          className="absolute top-1 left-1 z-20 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleImageSetting(slotKey, "showBg");
            }}
            className={`p-1.5 rounded-full shadow text-xs transition-colors ${
              settings.showBg
                ? "bg-[#8B3DFF] text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
            title={settings.showBg ? "Hide Background" : "Show Background"}
          >
            <PaintBucket className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleImageSetting(slotKey, "showBorder");
            }}
            className={`p-1.5 rounded-full shadow text-xs transition-colors ${
              settings.showBorder
                ? "bg-[#8B3DFF] text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
            title={settings.showBorder ? "Hide Border" : "Show Border"}
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleImageSetting(slotKey, "showShadow");
            }}
            className={`p-1.5 rounded-full shadow text-xs transition-colors ${
              settings.showShadow
                ? "bg-[#8B3DFF] text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
            title={settings.showShadow ? "Hide Shadow" : "Show Shadow"}
          >
            <Layers className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    };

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
      address: false,
      contact: false,
      price: false,
      description: false,
      specs: false,
      details: false,
      footer: false,
    });

    const toggleSectionLock = (section: string) => {
      setLockedSections((prev) => ({ ...prev, [section]: !prev[section] }));
    };

    // ── 6. Images States ─────────────────────────────────────────────────────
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
      image17: 1,
      image18: 1,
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
      image17: { x: 0, y: 0 },
      image18: { x: 0, y: 0 },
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
      image17: false,
      image18: false,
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
      image17: 0,
      image18: 0,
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
      image17: { x: 0, y: 0 },
      image18: { x: 0, y: 0 },
    });

    // ── 7. Modals & Slot Active State ────────────────────────────────────────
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

    const openImageSourceModal = (imageSlot: string, e?: React.MouseEvent) => {
      if (e?.altKey) return;
      setCurrentImageSlot(imageSlot);
      setShowGallery(true);
    };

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

    // Auto-populate from orderData & initial sync from context
    useEffect(() => {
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
            setAddressCode("");
            setRoadLabelBefore(oneNumMatch[1]);
            setRoadLabelAfter(oneNumMatch[2]);
          } else {
            setAddressCode("");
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
            image2: deletedImageSlots.includes("image2")
              ? prev.image2
              : prev.image2 || agentLogo,
            image8: deletedImageSlots.includes("image8")
              ? prev.image8
              : prev.image8 || agentLogo,
          }));
        }
      }

      if (formData) {
        const s = (val: any) =>
          typeof val === "string" ? val : val?.value || "";

        if (formData.leftDetailFields)
          setLeftDetailFields(formData.leftDetailFields);
        if (formData.rightDetailFields)
          setRightDetailFields(formData.rightDetailFields);
        if (formData.deletedStandardFieldIds)
          setDeletedStandardFieldIds(formData.deletedStandardFieldIds);
        if (formData.deletedDetailFields)
          setDeletedDetailFields(formData.deletedDetailFields);

        if (formData.bedroom) setBedroom(s(formData.bedroom));
        if (formData.bathroom) setBathroom(s(formData.bathroom));
        if (formData.sqft) setSqft(s(formData.sqft));
        if (formData.builtYear) setBuiltYear(s(formData.builtYear));
        if (formData.description) setDescription(s(formData.description));
        if (formData.fullName) setFullName(s(formData.fullName));
        if (formData.email) setEmail(s(formData.email));
        if (formData.propertyName) setPropertyName(s(formData.propertyName));
        if (formData.amount) setAmount(s(formData.amount));
        if (formData.number) setNumber(s(formData.number));
        if (formData.addressCode) setAddressCode(s(formData.addressCode));
        if (formData.roadName) setRoadName(s(formData.roadName));
        if (formData.cityLine) setCityLine(s(formData.cityLine));

        if (formData.contactLabel) setContactLabel(s(formData.contactLabel));
        if (formData.phoneLabel) setPhoneLabel(s(formData.phoneLabel));
        if (formData.emailLabel) setEmailLabel(s(formData.emailLabel));
        if (formData.roadLabelBefore)
          setRoadLabelBefore(s(formData.roadLabelBefore));
        if (formData.roadLabelAfter)
          setRoadLabelAfter(s(formData.roadLabelAfter));
        if (formData.bedroomLabel) setBedroomLabel(s(formData.bedroomLabel));
        if (formData.bathroomLabel) setBathroomLabel(s(formData.bathroomLabel));
        if (formData.sqftLabel) setSqftLabel(s(formData.sqftLabel));
        if (formData.builtYearLabel)
          setBuiltYearLabel(s(formData.builtYearLabel));
        if (formData.printedByText) setPrintedByText(s(formData.printedByText));
        if (formData.disclaimerText)
          setDisclaimerText(s(formData.disclaimerText));

        if (formData.images) {
          const loadedImages = formData.images as typeof images;
          setImages((prev) => {
            const next = { ...prev };
            (Object.keys(loadedImages) as Array<keyof typeof images>).forEach(
              (k) => {
                if (loadedImages[k]) {
                  next[k] = loadedImages[k];
                }
              },
            );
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
          setFieldPositions(
            formData.fieldPositions as Record<string, { x: number; y: number }>,
          );
        }
        if ((formData as any).imageSettings) {
          setImageSettings((prev) => ({
            ...prev,
            ...((formData as any).imageSettings as Record<
              string,
              ImageSettingOptions
            >),
          }));
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orderData]);

    // Update context when local state changes
    useEffect(() => {
      updateFormData({
        leftDetailFields,
        rightDetailFields,
        deletedStandardFieldIds,
        deletedDetailFields,
        bedroom,
        bathroom,
        sqft,
        builtYear,
        description,
        fullName,
        email,
        propertyName,
        amount,
        number,
        addressCode,
        roadName,
        cityLine,
        contactLabel,
        phoneLabel,
        emailLabel,
        roadLabelBefore,
        roadLabelAfter,
        bedroomLabel,
        bathroomLabel,
        sqftLabel,
        builtYearLabel,
        printedByText,
        disclaimerText,
        images,
        imageScales: scale,
        imagePositions: position,
        imageRotations: rotation,
        fieldPositions,
      });
    }, [
      leftDetailFields,
      rightDetailFields,
      deletedStandardFieldIds,
      deletedDetailFields,
      bedroom,
      bathroom,
      sqft,
      builtYear,
      description,
      fullName,
      email,
      propertyName,
      amount,
      number,
      addressCode,
      roadName,
      cityLine,
      contactLabel,
      phoneLabel,
      emailLabel,
      roadLabelBefore,
      roadLabelAfter,
      bedroomLabel,
      bathroomLabel,
      sqftLabel,
      builtYearLabel,
      printedByText,
      disclaimerText,
      images,
      scale,
      position,
      rotation,
      fieldPositions,
      updateFormData,
    ]);

    // --- Handlers ---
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
      }
    };

    const handleDelete = (
      key: keyof typeof images,
      ref: React.RefObject<HTMLInputElement | null>,
    ) => {
      setDeletedImageSlots((prev) =>
        prev.includes(String(key)) ? prev : [...prev, String(key)],
      );
      setImages((prev) => ({ ...prev, [key]: null }));
      setScale((prev) => ({ ...prev, [key]: 1 }));
      setPosition((prev) => ({ ...prev, [key]: { x: 0, y: 0 } }));
      setRotation((prev) => ({ ...prev, [key]: 0 }));
      if (ref.current) ref.current.value = "";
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
      setShowGallery(false);
      setCurrentImageSlot(null);
    };

    useImperativeHandle(ref, () => ({
      exportToPayload: async () => {
        const payload = await featureSheetService.buildPayload({
          orderUuid: orderData?.uuid || "",
          templateKey: "BCFPStandard7",
          uploadedBy: "admin",
          type: "template",
          primaryColor: "#8FABBA",
          offeredAtPrice: {
            value: amount,
            style: {
              fontWeight: "500",
              fontFamily: "TrajanProRegular, serif",
              color: "#B3B394",
              textAlign: "left",
              ...fieldStyles.amount,
              fontSize: fieldStyles.amount?.fontSize || "28px",
            },
          },
          realtorName: {
            value: fullName,
            style: {
              fontWeight: "normal",
              fontFamily: "TrajanProRegular, serif",
              color: "#FFFFFF",
              textAlign: "left",
              ...fieldStyles.fullName,
              fontSize: fieldStyles.fullName?.fontSize || "14px",
            },
          },
          emailLink: {
            value: email,
            style: {
              fontWeight: "normal",
              fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
              color: "#000000",
              textAlign: "left",
              ...fieldStyles.email,
              fontSize: fieldStyles.email?.fontSize || "14px",
            },
          },
          companyName: {
            value: propertyName,
            style: {
              fontWeight: "normal",
              fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
              color: "#000000",
              textAlign: "left",
              ...fieldStyles.propertyName,
              fontSize: fieldStyles.propertyName?.fontSize || "14px",
            },
          },
          propertyNotesTitle: {
            value: roadName,
            style: {
              fontWeight: "300",
              fontFamily: "TrajanProRegular, serif",
              color: "#FFFFFF",
              ...fieldStyles.roadName,
              fontSize: fieldStyles.roadName?.fontSize || "28px",
            },
          },
          propertyNotesDescription: {
            value: description,
            style: {
              fontWeight: "normal",
              fontFamily: "Arial, sans-serif",
              color: "#FFFFFF",
              textAlign: "left",
              fontStyle: "normal",
              ...fieldStyles.description,
              fontSize: fieldStyles.description?.fontSize || "12px",
            },
          },
          expandedDetail1Title: leftDetailFields.find(
            (f) => f.id === "byLawRestrictions",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "byLawRestrictions",
                )!.title,
                style: {
                  ...leftDetailFields.find((f) => f.id === "byLawRestrictions")!
                    .titleStyle,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "byLawRestrictions")!
                      .titleStyle?.fontSize || "12px",
                },
              }
            : undefined,
          expandedDetail1Description: leftDetailFields.find(
            (f) => f.id === "byLawRestrictions",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "byLawRestrictions",
                )!.value,
                style: {
                  ...leftDetailFields.find((f) => f.id === "byLawRestrictions")!
                    .style,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "byLawRestrictions")!
                      .style?.fontSize || "8px",
                },
              }
            : undefined,
          expandedDetail2Title: leftDetailFields.find(
            (f) => f.id === "maintFees",
          )
            ? {
                value: leftDetailFields.find((f) => f.id === "maintFees")!
                  .title,
                style: {
                  ...leftDetailFields.find((f) => f.id === "maintFees")!
                    .titleStyle,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "maintFees")!
                      .titleStyle?.fontSize || "12px",
                },
              }
            : undefined,
          expandedDetail2Description: leftDetailFields.find(
            (f) => f.id === "maintFees",
          )
            ? {
                value: leftDetailFields.find((f) => f.id === "maintFees")!
                  .value,
                style: {
                  ...leftDetailFields.find((f) => f.id === "maintFees")!.style,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "maintFees")!.style
                      ?.fontSize || "8px",
                },
              }
            : undefined,
          expandedDetail3Title: leftDetailFields.find(
            (f) => f.id === "maintFeesInclude",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "maintFeesInclude",
                )!.title,
                style: {
                  ...leftDetailFields.find((f) => f.id === "maintFeesInclude")!
                    .titleStyle,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "maintFeesInclude")!
                      .titleStyle?.fontSize || "12px",
                },
              }
            : undefined,
          expandedDetail3Description: leftDetailFields.find(
            (f) => f.id === "maintFeesInclude",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "maintFeesInclude",
                )!.value,
                style: {
                  ...leftDetailFields.find((f) => f.id === "maintFeesInclude")!
                    .style,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "maintFeesInclude")!
                      .style?.fontSize || "8px",
                },
              }
            : undefined,
          expandedDetail4Title: leftDetailFields.find(
            (f) => f.id === "featuresIncluded",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "featuresIncluded",
                )!.title,
                style: {
                  ...leftDetailFields.find((f) => f.id === "featuresIncluded")!
                    .titleStyle,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "featuresIncluded")!
                      .titleStyle?.fontSize || "12px",
                },
              }
            : undefined,
          expandedDetail4Description: leftDetailFields.find(
            (f) => f.id === "featuresIncluded",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "featuresIncluded",
                )!.value,
                style: {
                  ...leftDetailFields.find((f) => f.id === "featuresIncluded")!
                    .style,
                  fontSize:
                    leftDetailFields.find((f) => f.id === "featuresIncluded")!
                      .style?.fontSize || "8px",
                },
              }
            : undefined,
          keyHighlightLabel:
            rightDetailFields.find((f) => f.id === "siteInfluences")?.title ||
            "SITE INFLUENCES:",
          keyHighlights: (() => {
            const sf = rightDetailFields.find((f) => f.id === "siteInfluences");
            return sf && sf.value ? sf.value.split("\n").filter(Boolean) : [];
          })(),
          otherDetails: {
            ...[...leftDetailFields, ...rightDetailFields]
              .filter(
                (f) =>
                  ![
                    "byLawRestrictions",
                    "maintFees",
                    "maintFeesInclude",
                    "featuresIncluded",
                    "siteInfluences",
                  ].includes(f.id),
              )
              .reduce(
                (acc, f) => ({
                  ...acc,
                  [f.id]: {
                    title: f.title,
                    value: f.value,
                    style: f.style || ({} as TextStyle),
                  },
                }),
                {} as Record<string, any>,
              ),
            number: {
              value: number,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#000000",
                textAlign: "left",
                ...fieldStyles.number,
                fontSize: fieldStyles.number?.fontSize || "14px",
              },
            },
            addressCode: {
              value: addressCode,
              style: {
                fontWeight: "300",
                fontFamily: "TrajanProRegular, serif",
                color: "#FFFFFF",
                textAlign: "left",
                ...fieldStyles.addressCode,
                fontSize: fieldStyles.addressCode?.fontSize || "28px",
              },
            },
            cityLine: {
              value: cityLine,
              style: {
                fontWeight: "400",
                fontFamily: "Arial, sans-serif",
                color: "#FFFFFF",
                textAlign: "center",
                ...fieldStyles.cityLine,
                fontSize: fieldStyles.cityLine?.fontSize || "16px",
              },
            },
            contactLabel: {
              value: contactLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "TrajanProRegular, serif",
                color: "#FFFFFF",
                textAlign: "left",
                ...fieldStyles.contactLabel,
                fontSize: fieldStyles.contactLabel?.fontSize || "14px",
              },
            },
            phoneLabel: {
              value: phoneLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#000000",
                textAlign: "left",
                ...fieldStyles.phoneLabel,
                fontSize: fieldStyles.phoneLabel?.fontSize || "14px",
              },
            },
            emailLabel: {
              value: emailLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#000000",
                textAlign: "left",
                ...fieldStyles.emailLabel,
                fontSize: fieldStyles.emailLabel?.fontSize || "14px",
              },
            },
            roadLabelBefore: {
              value: roadLabelBefore,
              style: {
                fontWeight: "300",
                fontFamily: "TrajanProRegular, serif",
                color: "#FFFFFF",
                ...fieldStyles.roadLabelBefore,
                fontSize: fieldStyles.roadLabelBefore?.fontSize || "28px",
              },
            },
            roadLabelAfter: {
              value: roadLabelAfter,
              style: {
                fontWeight: "300",
                fontFamily: "TrajanProRegular, serif",
                color: "#FFFFFF",
                ...fieldStyles.roadLabelAfter,
                fontSize: fieldStyles.roadLabelAfter?.fontSize || "28px",
              },
            },
            bedroom: {
              value: bedroom,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.bedroom,
                fontSize: fieldStyles.bedroom?.fontSize || "14px",
              },
            },
            bathroom: {
              value: bathroom,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.bathroom,
                fontSize: fieldStyles.bathroom?.fontSize || "14px",
              },
            },
            sqft: {
              value: sqft,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.sqft,
                fontSize: fieldStyles.sqft?.fontSize || "14px",
              },
            },
            builtYear: {
              value: builtYear,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.builtYear,
                fontSize: fieldStyles.builtYear?.fontSize || "14px",
              },
            },
            bedroomLabel: {
              value: bedroomLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.bedroomLabel,
                fontSize: fieldStyles.bedroomLabel?.fontSize || "14px",
              },
            },
            bathroomLabel: {
              value: bathroomLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.bathroomLabel,
                fontSize: fieldStyles.bathroomLabel?.fontSize || "14px",
              },
            },
            sqftLabel: {
              value: sqftLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.sqftLabel,
                fontSize: fieldStyles.sqftLabel?.fontSize || "14px",
              },
            },
            builtYearLabel: {
              value: builtYearLabel,
              style: {
                fontWeight: "normal",
                fontFamily: "var(--font-alexandria), Alexandria, sans-serif",
                color: "#FFFFFF",
                ...fieldStyles.builtYearLabel,
                fontSize: fieldStyles.builtYearLabel?.fontSize || "14px",
              },
            },
            printedByText: {
              value: printedByText,
              style: {
                fontWeight: "700",
                color: "#FFFFFF",
                ...fieldStyles.printedByText,
                fontSize: fieldStyles.printedByText?.fontSize || "15px",
              },
            },
            disclaimerText: {
              value: disclaimerText,
              style: {
                fontWeight: "700",
                color: "#FFFFFF",
                ...fieldStyles.disclaimerText,
                fontSize: fieldStyles.disclaimerText?.fontSize || "10px",
              },
            },
            fieldPositions,
            fieldStyles,
            _fieldPositions: fieldPositions,
            _fieldStyles: fieldStyles,
            _lockedSections: lockedSections,
            _leftDetailFields: leftDetailFields,
            _rightDetailFields: rightDetailFields,
            _deletedDetailFields: deletedDetailFields,
            _deletedStandardFieldIds: deletedStandardFieldIds,
            imageSettings,
            processingSlots,
            deletedImageSlots,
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
        if (!payload) return;
        hasImportedPayloadRef.current = true;
        const state = featureSheetService.parsePayloadToState(payload);
        const s = (val: any) =>
          typeof val === "string" ? val : val?.value || "";

        if (state.offeredAtPrice) setAmount(s(state.offeredAtPrice));
        if (state.realtorName) setFullName(s(state.realtorName));
        if (state.emailLink) setEmail(s(state.emailLink));
        if (state.companyName || state.propertyName) {
          setPropertyName(s(state.companyName || state.propertyName));
        }
        if (state.propertyNotesTitle) setRoadName(s(state.propertyNotesTitle));
        if (state.propertyNotesDescription)
          setDescription(s(state.propertyNotesDescription));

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

        if (
          rawOtherDetails._lockedSections &&
          typeof rawOtherDetails._lockedSections === "object"
        ) {
          setLockedSections((prev) => ({
            ...prev,
            ...(rawOtherDetails._lockedSections as Record<string, boolean>),
          }));
        }

        const savedFieldPositions =
          rawOtherDetails._fieldPositions ||
          rawOtherDetails.fieldPositions ||
          (payload.content as any)?.fieldPositions ||
          (payload as any).fieldPositions;
        if (savedFieldPositions && typeof savedFieldPositions === "object") {
          setFieldPositions(
            savedFieldPositions as Record<string, { x: number; y: number }>,
          );
        }

        if (
          rawOtherDetails._leftDetailFields &&
          Array.isArray(rawOtherDetails._leftDetailFields)
        ) {
          setLeftDetailFields(
            rawOtherDetails._leftDetailFields as DetailField[],
          );
        }
        if (
          rawOtherDetails._rightDetailFields &&
          Array.isArray(rawOtherDetails._rightDetailFields)
        ) {
          setRightDetailFields(
            rawOtherDetails._rightDetailFields as DetailField[],
          );
        } else {
          // Restore detail fields from legacy/standard payload keys
          const leftFields: DetailField[] = [...DEFAULT_LEFT_DETAIL_FIELDS];
          const rightFields: DetailField[] = [...DEFAULT_RIGHT_DETAIL_FIELDS];

          if (state.expandedDetail1Description) {
            const idx = leftFields.findIndex((f) => f.id === "byLawRestrictions");
            if (idx !== -1)
              leftFields[idx].value = s(state.expandedDetail1Description);
          }
          if (state.expandedDetail2Description) {
            const idx = leftFields.findIndex((f) => f.id === "maintFees");
            if (idx !== -1)
              leftFields[idx].value = s(state.expandedDetail2Description);
          }
          if (state.expandedDetail3Description) {
            const idx = leftFields.findIndex((f) => f.id === "maintFeesInclude");
            if (idx !== -1)
              leftFields[idx].value = s(state.expandedDetail3Description);
          }
          if (state.expandedDetail4Description) {
            const idx = leftFields.findIndex((f) => f.id === "featuresIncluded");
            if (idx !== -1)
              leftFields[idx].value = s(state.expandedDetail4Description);
          }

          if (state.keyHighlights) {
            const idx = rightFields.findIndex((f) => f.id === "siteInfluences");
            if (idx !== -1) {
              rightFields[idx].value = Array.isArray(state.keyHighlights)
                ? state.keyHighlights.map((h) => s(h)).join("\n")
                : s(state.keyHighlights);
            }
          }

          if (rawOtherDetails.amenities) {
            const idx = rightFields.findIndex((f) => f.id === "amenities");
            if (idx !== -1) rightFields[idx].value = s(rawOtherDetails.amenities);
          }
          if (rawOtherDetails.view) {
            const idx = rightFields.findIndex((f) => f.id === "view");
            if (idx !== -1) rightFields[idx].value = s(rawOtherDetails.view);
          }

          setLeftDetailFields(leftFields);
          setRightDetailFields(rightFields);
        }

        if (state.otherDetails) {
          const details = state.otherDetails as Record<string, any>;
          if (details.number) setNumber(s(details.number));
          if (details.addressCode) setAddressCode(s(details.addressCode));
          if (details.cityLine) setCityLine(s(details.cityLine));

          if (details.contactLabel) setContactLabel(s(details.contactLabel));
          if (details.phoneLabel) setPhoneLabel(s(details.phoneLabel));
          if (details.emailLabel) setEmailLabel(s(details.emailLabel));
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
          if (details.bedroom) setBedroom(s(details.bedroom));
          if (details.bathroom) setBathroom(s(details.bathroom));
          if (details.sqft) setSqft(s(details.sqft));
          if (details.builtYear) setBuiltYear(s(details.builtYear));
          if (details.bedroomLabel) setBedroomLabel(s(details.bedroomLabel));
          if (details.bathroomLabel) setBathroomLabel(s(details.bathroomLabel));
          if (details.sqftLabel) setSqftLabel(s(details.sqftLabel));
          if (details.builtYearLabel)
            setBuiltYearLabel(s(details.builtYearLabel));
          if (details.printedByText) setPrintedByText(s(details.printedByText));
          if (details.disclaimerText)
            setDisclaimerText(s(details.disclaimerText));
        }

        // Restore saved styles
        const styles: Record<string, TextStyle> = {};
        const savedFieldStyles =
          rawOtherDetails._fieldStyles ||
          rawOtherDetails.fieldStyles ||
          (payload.content as any)?.fieldStyles ||
          (payload as any).fieldStyles;
        if (savedFieldStyles && typeof savedFieldStyles === "object") {
          Object.assign(styles, savedFieldStyles);
        }

        const c = payload.content;
        const st = (f: any) => (f as StyledTextField)?.style;

        if (st(c.offeredAtPrice)) styles.amount = st(c.offeredAtPrice);
        if (st(c.realtorName)) styles.fullName = st(c.realtorName);
        if (st(c.emailLink)) styles.email = st(c.emailLink);
        if (st(c.companyName)) styles.propertyName = st(c.companyName);
        else if (st(c.propertyName)) styles.propertyName = st(c.propertyName);
        if (st(c.propertyNotesTitle))
          styles.roadName = st(c.propertyNotesTitle);
        if (st(c.propertyNotesDescription))
          styles.description = st(c.propertyNotesDescription);

        const od = c.otherDetails as Record<string, any>;
        if (od) {
          if (st(od.number)) styles.number = st(od.number);
          if (st(od.addressCode)) styles.addressCode = st(od.addressCode);
          if (st(od.cityLine)) styles.cityLine = st(od.cityLine);
          if (st(od.contactLabel)) styles.contactLabel = st(od.contactLabel);
          if (st(od.phoneLabel)) styles.phoneLabel = st(od.phoneLabel);
          if (st(od.emailLabel)) styles.emailLabel = st(od.emailLabel);
          if (st(od.roadLabelBefore))
            styles.roadLabelBefore = st(od.roadLabelBefore);
          if (st(od.roadLabelAfter))
            styles.roadLabelAfter = st(od.roadLabelAfter);
          if (st(od.bedroom)) styles.bedroom = st(od.bedroom);
          if (st(od.bathroom)) styles.bathroom = st(od.bathroom);
          if (st(od.sqft)) styles.sqft = st(od.sqft);
          if (st(od.builtYear)) styles.builtYear = st(od.builtYear);
          if (st(od.bedroomLabel)) styles.bedroomLabel = st(od.bedroomLabel);
          if (st(od.bathroomLabel)) styles.bathroomLabel = st(od.bathroomLabel);
          if (st(od.sqftLabel)) styles.sqftLabel = st(od.sqftLabel);
          if (st(od.builtYearLabel))
            styles.builtYearLabel = st(od.builtYearLabel);
          if (st(od.printedByText)) styles.printedByText = st(od.printedByText);
          if (st(od.disclaimerText))
            styles.disclaimerText = st(od.disclaimerText);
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

        if (
          rawOtherDetails.imageSettings &&
          typeof rawOtherDetails.imageSettings === "object"
        ) {
          setImageSettings((prev) => ({
            ...prev,
            ...(rawOtherDetails.imageSettings as Record<
              string,
              ImageSettingOptions
            >),
          }));
        }

        if (state.images) {
          const loadedImages = state.images as unknown as typeof images;
          const logoUrl =
            loadedImages.image8 || loadedImages.image2 || defaultAgentLogo || null;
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
                ...(logoUrl
                  ? {
                      image2: loadedImages.image2 || logoUrl,
                      image8: loadedImages.image8 || logoUrl,
                    }
                  : {}),
              },
              sProcessing,
              sDeleted,
            ),
          );
        } else if (defaultAgentLogo) {
          setImages((prev) => ({
            ...prev,
            image2: sDeleted.includes("image2")
              ? null
              : prev.image2 || defaultAgentLogo,
            image8: sDeleted.includes("image8")
              ? null
              : prev.image8 || defaultAgentLogo,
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
        if ((state as any).imageRotations)
          setRotation((prev) => ({
            ...prev,
            ...((state as any).imageRotations as unknown as typeof rotation),
          }));
      },
    }));

    return (
      <FontFolderProvider value="BcfpStandard7">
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
          {/* TOP SHEET BANNERS (PAGE 4 | PAGE 1) */}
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

          {/* pdf-page 1 (SPREAD 1: PAGE 4 | PAGE 1) */}
          <div
            className="flex items-stretch pdf-page bg-[#8FABBA] shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
            style={{
              width: showBleed ? "17.25in" : "17in",
              height: showBleed ? "11.25in" : "11in",
              zoom: 0.55,
              margin: "0 auto",
              marginBottom: "40px",
            }}
          >
            {/* CONTAINER 1: FULL-BLEED DECORATIVE SVG (SHIFTED TO BLEED CONTAINER) */}
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 1251 828"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute top-0 left-0 right-0 bottom-0 pointer-events-none"
            >
              <path
                opacity="0.199997"
                d="M658.72 298.091C666.55 295.394 665.115 283.919 665.99 277.192C666.011 277.037 665.963 276.896 665.855 276.776C665.743 276.666 665.592 276.611 665.434 276.633C664.067 276.799 660.732 277.291 657.419 278.432C653.975 279.618 650.553 281.506 649.387 284.462C647.426 289.414 649.255 298.923 655.546 298.656C656.746 298.604 657.797 298.409 658.72 298.091ZM830.04 231.206C833.176 230.126 835.267 227.01 834.66 222.781C833.798 216.728 827.452 213.719 826.27 213.21C826.193 213.177 826.108 213.175 826.033 213.201C825.994 213.214 825.957 213.235 825.924 213.263L821.341 217.145C816.75 222.516 817.919 228.405 823.896 230.872C826.081 231.775 828.233 231.828 830.04 231.206ZM669.078 279.342C669.114 279.33 669.148 279.312 669.181 279.289C669.36 279.161 669.407 278.914 669.279 278.735C669.175 278.588 668.987 278.537 668.824 278.593C668.788 278.606 668.753 278.624 668.72 278.647C668.541 278.774 668.502 279.019 668.623 279.201C668.732 279.345 668.917 279.398 669.078 279.342ZM671.433 278.016C671.494 277.994 671.554 277.964 671.609 277.924C671.92 277.702 671.995 277.271 671.772 276.96C671.589 276.704 671.267 276.608 670.985 276.705C670.923 276.726 670.864 276.757 670.808 276.797C670.497 277.02 670.422 277.45 670.644 277.761C670.827 278.017 671.151 278.113 671.433 278.016ZM669.191 277.402C669.259 277.378 669.326 277.345 669.389 277.302C669.746 277.047 669.83 276.547 669.575 276.189C669.367 275.901 668.994 275.793 668.672 275.904C668.602 275.928 668.535 275.962 668.472 276.007C668.112 276.255 668.028 276.755 668.283 277.113C668.494 277.409 668.865 277.514 669.191 277.402ZM666.948 275.781C666.982 275.77 667.016 275.753 667.048 275.73C667.226 275.602 667.271 275.348 667.143 275.169C667.039 275.022 666.851 274.971 666.688 275.027C666.651 275.04 666.617 275.057 666.584 275.081C666.405 275.208 666.365 275.453 666.493 275.632C666.592 275.782 666.783 275.838 666.948 275.781ZM668.848 275.002C668.932 274.973 669.014 274.932 669.091 274.878C669.534 274.56 669.629 273.949 669.321 273.51C669.061 273.15 668.603 273.016 668.2 273.154C668.114 273.184 668.032 273.225 667.954 273.28C667.517 273.595 667.415 274.208 667.723 274.647C667.983 275.007 668.446 275.14 668.848 275.002ZM666.153 273.832C666.269 273.792 666.366 273.71 666.429 273.598C666.519 273.427 666.512 273.239 666.407 273.078C663.993 269.475 661.893 267.498 657.164 265.493C654.54 264.378 652.107 264.403 650.136 265.081C646.294 266.404 644.213 270.209 645.923 272.889C648.148 276.381 649.554 278.827 653.635 277.422C654.293 277.195 655.023 276.868 655.835 276.428C656.945 275.827 658.035 275.363 659.07 275.006C662.087 273.967 664.653 273.838 665.982 273.859C666.042 273.859 666.099 273.85 666.153 273.832ZM812.936 221.19C817.933 219.469 823.671 214.101 822.337 208.718C822.311 208.62 822.244 208.544 822.147 208.503C822.067 208.464 821.989 208.462 821.914 208.488C821.896 208.494 821.878 208.502 821.861 208.511C821.659 208.619 821.46 208.705 821.26 208.774C818.551 209.706 815.765 207.346 804.748 209.433C803.009 209.762 801.482 210.164 800.151 210.622C792.063 213.407 791.309 218.269 795.327 221.495C799.988 225.249 803.605 224.168 812.652 221.284C812.747 221.254 812.841 221.223 812.936 221.19ZM587.349 297.874C591.737 296.363 590.979 290.341 590.034 284.405C588.59 275.275 582.251 268.804 578.438 270.117C578.435 270.118 578.431 270.12 578.428 270.121C578.424 270.122 578.42 270.124 578.416 270.125C575.026 271.292 565.443 271.123 563.271 271.063C563.23 271.061 563.191 271.067 563.155 271.079C563.096 271.1 563.044 271.138 563.001 271.189C562.937 271.269 562.913 271.368 562.941 271.474C564.353 277.469 557.799 288.577 574.949 295.651C581.105 298.191 584.978 298.69 587.349 297.874ZM827.239 211.572C827.335 211.538 827.424 211.479 827.493 211.393C827.689 211.145 827.651 210.794 827.409 210.597C827.25 210.472 827.049 210.442 826.874 210.503C826.776 210.537 826.685 210.599 826.615 210.689C826.418 210.93 826.456 211.28 826.697 211.478C826.858 211.604 827.061 211.633 827.239 211.572ZM824.822 212.346C824.918 212.313 825.007 212.253 825.077 212.168C825.272 211.919 825.234 211.569 824.992 211.371C824.833 211.246 824.632 211.217 824.457 211.277C824.359 211.311 824.269 211.373 824.198 211.463C824.001 211.704 824.039 212.055 824.28 212.252C824.441 212.378 824.644 212.407 824.822 212.346ZM825.193 210.767C825.324 210.722 825.443 210.64 825.535 210.524C825.788 210.205 825.742 209.734 825.42 209.473C825.207 209.305 824.933 209.266 824.695 209.348C824.568 209.392 824.451 209.47 824.36 209.582C824.102 209.911 824.155 210.379 824.477 210.641C824.684 210.809 824.956 210.848 825.193 210.767ZM827.546 209.901C827.673 209.857 827.79 209.778 827.881 209.666C828.14 209.338 828.093 208.867 827.765 208.608C827.558 208.44 827.288 208.4 827.053 208.48C826.924 208.525 826.806 208.606 826.714 208.722C826.453 209.043 826.502 209.522 826.821 209.776C827.035 209.943 827.309 209.983 827.546 209.901ZM828.127 207.847C828.224 207.814 828.313 207.754 828.382 207.669C828.58 207.427 828.54 207.07 828.298 206.872C828.139 206.751 827.937 206.724 827.761 206.785C827.664 206.818 827.574 206.878 827.504 206.964C827.307 207.206 827.345 207.556 827.586 207.753C827.747 207.879 827.95 207.908 828.127 207.847ZM825.723 208.302C825.853 208.257 825.973 208.176 826.066 208.062C826.327 207.741 826.273 207.273 825.952 207.011C825.738 206.844 825.464 206.804 825.227 206.886C825.099 206.93 824.982 207.009 824.891 207.121C824.633 207.449 824.687 207.918 825.008 208.178C825.215 208.347 825.486 208.383 825.723 208.302ZM823.872 208.9C823.97 208.866 824.059 208.806 824.129 208.721C824.317 208.474 824.279 208.124 824.037 207.927C823.883 207.8 823.681 207.771 823.506 207.831C823.408 207.865 823.318 207.927 823.251 208.016C823.053 208.257 823.091 208.607 823.333 208.805C823.489 208.933 823.694 208.961 823.872 208.9ZM826.291 206.403C826.388 206.37 826.477 206.309 826.546 206.221C826.737 205.982 826.698 205.631 826.457 205.434C826.301 205.306 826.099 205.277 825.923 205.337C825.826 205.371 825.737 205.43 825.668 205.516C825.47 205.757 825.511 206.114 825.752 206.312C825.911 206.433 826.115 206.464 826.291 206.403ZM712.615 237.431C716.668 236.035 716.912 233.12 719.13 228.056C721.806 221.966 723.712 214.362 718.982 215.991C717.87 216.374 716.391 217.268 714.469 218.811C708.802 223.364 707.126 225.11 705.643 225.62C704.486 226.019 703.446 225.665 700.72 225.304C699.092 225.089 697.323 225.408 695.484 226.041C690.49 227.761 684.984 231.797 680.434 233.726C680.312 233.776 680.235 233.893 680.232 234.027C680.231 234.167 680.311 234.28 680.438 234.335C683.011 235.357 691.962 238.55 703.343 238.462C707.776 238.429 710.645 238.109 712.615 237.431ZM677.515 234.991C677.736 234.915 677.937 234.778 678.094 234.581C678.541 234.031 678.452 233.219 677.902 232.773C677.543 232.487 677.081 232.422 676.68 232.56C676.458 232.636 676.254 232.775 676.096 232.974C675.65 233.524 675.739 234.335 676.289 234.781C676.648 235.064 677.112 235.13 677.515 234.991ZM582.344 267.471C583.108 267.208 583.874 266.886 584.636 266.497C594.885 261.276 593.242 246.649 581.622 244.292C578.169 243.595 575.483 243.72 573.342 244.458C568.271 246.204 566.254 251.383 564.37 257.209L563.556 264.697C563.545 264.833 563.61 264.951 563.724 265.019C565.067 265.81 573.626 270.473 582.344 267.471ZM560.31 274.024C560.459 273.973 560.596 273.88 560.702 273.747C561.01 273.369 560.945 272.821 560.576 272.519C560.334 272.325 560.018 272.281 559.742 272.375C559.591 272.427 559.452 272.521 559.344 272.654C559.044 273.03 559.108 273.578 559.483 273.878C559.722 274.073 560.036 274.118 560.31 274.024ZM672.503 234.393C672.724 234.317 672.927 234.18 673.085 233.986C673.528 233.428 673.441 232.624 672.884 232.181C672.528 231.892 672.066 231.826 671.663 231.965C671.443 232.041 671.241 232.177 671.084 232.371C670.639 232.928 670.726 233.733 671.277 234.179C671.633 234.467 672.098 234.532 672.503 234.393ZM678.528 230.913C678.896 230.786 679.234 230.558 679.496 230.234C680.235 229.311 680.093 227.964 679.17 227.225C678.573 226.744 677.803 226.635 677.132 226.866C676.763 226.993 676.424 227.223 676.161 227.551C675.42 228.467 675.564 229.821 676.487 230.56C677.084 231.037 677.856 231.144 678.528 230.913ZM563.292 269.794C563.559 269.702 563.804 269.537 563.994 269.303C564.531 268.631 564.425 267.651 563.752 267.115C563.322 266.766 562.759 266.687 562.269 266.857C562.001 266.949 561.755 267.114 561.563 267.349C561.026 268.021 561.132 269 561.804 269.537C562.239 269.884 562.803 269.962 563.292 269.794ZM559.033 270.728C559.183 270.677 559.321 270.584 559.428 270.454C559.735 270.076 559.67 269.528 559.295 269.228C559.056 269.029 558.745 268.984 558.471 269.079C558.319 269.131 558.178 269.226 558.069 269.361C557.767 269.729 557.834 270.284 558.203 270.587C558.445 270.781 558.759 270.822 559.033 270.728ZM673.046 230.608C673.415 230.481 673.753 230.252 674.014 229.925C674.753 229.002 674.604 227.658 673.689 226.916C673.092 226.439 672.318 226.329 671.646 226.56C671.278 226.687 670.941 226.915 670.679 227.242C669.934 228.168 670.082 229.512 671.006 230.251C671.597 230.731 672.372 230.84 673.046 230.608ZM553.949 270.283C554.099 270.231 554.238 270.138 554.345 270.008C554.645 269.632 554.588 269.082 554.212 268.782C553.969 268.585 553.655 268.541 553.383 268.634C553.232 268.687 553.093 268.781 552.986 268.915C552.679 269.293 552.741 269.833 553.12 270.141C553.357 270.336 553.673 270.377 553.949 270.283ZM680.25 226.401C680.26 226.397 680.268 226.394 680.278 226.39C682.174 225.656 691.827 221.938 699.673 219.237C700.659 218.897 701.617 218.574 702.527 218.275C702.573 218.259 702.618 218.244 702.664 218.228C711.551 215.168 716.59 200.669 709.524 187.33C705.44 179.612 697.298 176.928 690.684 179.205C685.813 180.882 681.771 185.252 680.796 192.284C679.265 203.306 676.676 215.327 679.842 226.177C679.864 226.268 679.922 226.339 680.011 226.383C680.092 226.422 680.168 226.429 680.25 226.401ZM557.805 267.181C558.072 267.089 558.318 266.922 558.509 266.683C559.056 266.016 558.943 265.039 558.278 264.501C557.842 264.153 557.277 264.072 556.787 264.241C556.521 264.332 556.277 264.498 556.088 264.734C555.551 265.406 555.657 266.385 556.329 266.922C556.757 267.27 557.317 267.349 557.805 267.181ZM668.954 227.702C669.176 227.626 669.381 227.487 669.539 227.288C669.986 226.738 669.897 225.927 669.339 225.483C668.985 225.199 668.52 225.133 668.118 225.272C667.897 225.347 667.696 225.485 667.541 225.681C667.095 226.231 667.184 227.042 667.734 227.489C668.089 227.776 668.551 227.841 668.954 227.702ZM561.035 264.213C561.185 264.162 561.321 264.069 561.428 263.936C561.728 263.56 561.67 263.01 561.294 262.711C561.052 262.516 560.735 262.472 560.461 262.566C560.312 262.617 560.175 262.711 560.069 262.843C559.769 263.219 559.826 263.769 560.202 264.069C560.445 264.263 560.761 264.307 561.035 264.213ZM674.577 224.123C674.799 224.047 675.003 223.908 675.16 223.709C675.607 223.16 675.518 222.348 674.968 221.902C674.609 221.62 674.146 221.556 673.743 221.695C673.523 221.771 673.32 221.907 673.162 222.102C672.716 222.652 672.805 223.464 673.355 223.91C673.714 224.196 674.176 224.261 674.577 224.123ZM555.061 264.305C555.212 264.253 555.35 264.16 555.456 264.027C555.756 263.651 555.699 263.101 555.323 262.801C555.08 262.607 554.764 262.563 554.49 262.657C554.34 262.709 554.203 262.802 554.097 262.935C553.79 263.313 553.854 263.86 554.23 264.16C554.468 264.356 554.786 264.4 555.061 264.305ZM666.144 221.283C666.215 221.258 666.271 221.212 666.309 221.143C675.602 205.855 682.983 200.316 668.591 184.919C663.434 179.403 659.726 177.791 657.207 178.659C653.539 179.922 652.394 186.443 652.971 193.822C654.12 208.694 663.948 219.322 665.794 221.205C665.868 221.278 665.962 221.312 666.066 221.301C666.093 221.297 666.12 221.291 666.144 221.283ZM785.493 172.785C789.486 171.411 788.793 165.935 787.936 160.537C786.618 152.226 780.855 146.337 777.38 147.534C777.378 147.534 777.377 147.535 777.375 147.536C777.371 147.537 777.367 147.538 777.363 147.54C774.276 148.602 765.565 148.448 763.584 148.395C763.546 148.395 763.511 148.401 763.479 148.412C763.428 148.43 763.383 148.462 763.343 148.511C763.285 148.581 763.259 148.673 763.285 148.771C764.575 154.222 758.611 164.334 774.209 170.762C779.812 173.072 783.336 173.527 785.493 172.785ZM751.693 183.713C763.767 179.556 763.226 168.214 760.529 161.51C758.234 155.803 757.959 150.498 757.931 148.905C757.927 148.799 757.879 148.708 757.788 148.657C757.711 148.61 757.631 148.597 757.552 148.624C757.533 148.63 757.514 148.639 757.496 148.65L744.354 155.372C727.117 163.751 738.189 187.896 750.988 183.943C751.228 183.869 751.463 183.792 751.693 183.713ZM760.898 151.091C761.033 151.044 761.158 150.96 761.256 150.84C761.526 150.499 761.477 149.996 761.136 149.725C760.915 149.546 760.628 149.506 760.38 149.592C760.243 149.639 760.117 149.724 760.021 149.845C759.743 150.189 759.798 150.682 760.141 150.959C760.362 151.136 760.649 151.177 760.898 151.091ZM763.604 147.242C763.848 147.158 764.071 147.006 764.245 146.788C764.731 146.184 764.638 145.292 764.023 144.801C763.631 144.487 763.118 144.414 762.672 144.568C762.429 144.652 762.206 144.802 762.033 145.016C761.55 145.628 761.643 146.521 762.255 147.003C762.647 147.322 763.159 147.396 763.604 147.242ZM759.736 148.089C759.872 148.043 759.995 147.96 760.09 147.839C760.368 147.496 760.312 146.995 759.971 146.725C759.75 146.546 759.462 146.505 759.214 146.591C759.077 146.638 758.952 146.723 758.856 146.844C758.585 147.186 758.635 147.688 758.976 147.96C759.197 148.135 759.486 148.175 759.736 148.089ZM755.102 147.689C755.238 147.642 755.364 147.557 755.46 147.436C755.738 147.093 755.681 146.592 755.34 146.321C755.119 146.142 754.835 146.101 754.587 146.186C754.45 146.233 754.324 146.319 754.226 146.441C753.954 146.781 754.004 147.285 754.345 147.555C754.566 147.735 754.853 147.775 755.102 147.689ZM758.614 144.862C758.858 144.778 759.082 144.626 759.256 144.411C759.749 143.804 759.649 142.914 759.042 142.421C758.65 142.106 758.137 142.034 757.691 142.188C757.448 142.272 757.225 142.422 757.052 142.636C756.562 143.25 756.662 144.141 757.266 144.626C757.659 144.944 758.169 145.015 758.614 144.862ZM744.378 148.883C747.837 147.692 751.029 145.96 755.032 143.843C755.115 143.798 755.169 143.713 755.185 143.617C755.201 143.52 755.168 143.425 755.096 143.358C750.929 139.385 745.356 130.059 739.796 129.594C738.195 129.462 736.392 129.777 734.598 130.394C730.739 131.723 726.924 134.456 725.267 137.157C722.036 142.423 720.992 150.709 732.625 150.683C737.441 150.681 741.034 150.034 744.378 148.883ZM761.552 142.164C761.687 142.117 761.811 142.033 761.906 141.914C762.184 141.57 762.127 141.07 761.786 140.799C761.569 140.618 761.284 140.577 761.034 140.663C760.897 140.71 760.77 140.796 760.671 140.919C760.401 141.259 760.458 141.76 760.799 142.031C761.015 142.208 761.303 142.25 761.552 142.164ZM756.112 142.248C756.249 142.2 756.376 142.115 756.475 141.992C756.749 141.659 756.699 141.155 756.355 140.877C756.135 140.702 755.846 140.664 755.595 140.751C755.458 140.798 755.332 140.881 755.233 141C754.963 141.34 755.019 141.841 755.363 142.119C755.582 142.293 755.864 142.333 756.112 142.248ZM758.059 139.405C758.094 139.393 758.128 139.374 758.158 139.348C759.791 137.952 773.075 126.079 763.225 117.449C759.364 114.068 755.861 113.635 753.012 114.616C748.125 116.299 745.162 122.145 745.626 124.416C747.273 132.437 751.262 135.629 757.815 139.384C757.892 139.426 757.98 139.432 758.059 139.405ZM802.874 78.6019C806.279 77.4299 809.829 73.9119 818.357 67.4779C833.854 55.7749 820.044 44.8509 803.903 40.6569C798.04 39.1339 793.598 39.3109 790.066 40.5269C783.874 42.6589 780.474 47.9869 777.113 52.9449C774.137 57.3219 768.36 61.0949 763.874 63.5559C755.584 68.1109 757.837 68.8299 763.847 70.3359C773.321 72.6969 782.911 73.7869 792.172 77.0879C797.405 78.9519 800.091 79.5609 802.874 78.6019ZM681.409 105.1C688.023 102.822 694.016 97.5419 691.868 91.0159C686.319 74.1839 666.975 82.7269 655.305 84.4419C655.252 84.4489 655.201 84.4619 655.153 84.4779C654.978 84.5389 654.834 84.6579 654.743 84.8249C654.619 85.0419 654.602 85.2789 654.698 85.5099C656.387 89.5519 663.554 105.258 673.214 106.242C675.673 106.493 678.597 106.068 681.409 105.1ZM747.564 81.0709C748.097 80.8879 748.586 80.5559 748.964 80.0849C750.039 78.7479 749.82 76.7919 748.486 75.7239C747.628 75.0279 746.507 74.8719 745.533 75.2079C745 75.3909 744.51 75.7219 744.131 76.1909C743.056 77.5279 743.275 79.4839 744.601 80.5549C745.465 81.2499 746.588 81.4069 747.564 81.0709ZM755.887 75.4299C756.3 75.2869 756.679 75.0309 756.974 74.6669C757.806 73.6299 757.64 72.1179 756.602 71.2859C755.936 70.7469 755.069 70.6249 754.313 70.8849C753.9 71.0279 753.521 71.2839 753.226 71.6479C752.394 72.6859 752.56 74.1969 753.59 75.0319C754.261 75.5689 755.13 75.6899 755.887 75.4299ZM749.433 71.7749C749.966 71.5909 750.455 71.2599 750.832 70.7869C751.908 69.4509 751.699 67.4999 750.362 66.4249C749.501 65.7349 748.382 65.5769 747.408 65.9129C746.874 66.0969 746.383 66.4289 746.002 66.9019C744.924 68.2309 745.143 70.1869 746.477 71.2549C747.336 71.9519 748.458 72.1099 749.433 71.7749ZM754.881 65.3679C755.295 65.2259 755.674 64.9689 755.969 64.6019C756.8 63.5639 756.635 62.0519 755.604 61.2179C754.935 60.6819 754.069 60.5599 753.315 60.8199C752.899 60.9629 752.518 61.2209 752.223 61.5899C751.389 62.6199 751.557 64.1389 752.588 64.9729C753.257 65.5059 754.126 65.6279 754.881 65.3679ZM740.795 67.6719C741.328 67.4879 741.818 67.1579 742.195 66.6849C743.271 65.3489 743.062 63.3979 741.725 62.3229C740.863 61.6289 739.747 61.4729 738.775 61.8079C738.239 61.9919 737.747 62.3259 737.365 62.7999C736.289 64.1369 736.506 66.0849 737.832 67.1559C738.696 67.8509 739.82 68.0089 740.795 67.6719ZM748.979 60.7479C749.15 60.6889 749.312 60.5959 749.459 60.4689C756.446 54.4299 764.005 47.6329 767.981 39.2289C771.851 31.0689 773.484 20.6069 772.766 11.6139C771.768 -0.898078 754.719 -6.79409 746.086 -4.96109C745.67 -4.87209 745.245 -4.75209 744.812 -4.60309C736.254 -1.65609 724.776 12.5419 726.079 16.6909C727.455 21.0479 722.744 39.0429 734.48 45.8849C742.806 50.7379 746.006 56.7699 747.16 59.8819C747.332 60.3339 747.681 60.6519 748.161 60.7749C748.444 60.8469 748.722 60.8369 748.979 60.7479ZM738.428 58.9639C738.843 58.8209 739.224 58.5629 739.519 58.1939C740.354 57.1639 740.188 55.6519 739.15 54.8199C738.484 54.2809 737.615 54.1559 736.859 54.4169C736.447 54.5589 736.068 54.8149 735.774 55.1819C734.942 56.2199 735.108 57.7319 736.138 58.5659C736.807 59.1019 737.674 59.2239 738.428 58.9639ZM652.477 84.5489C652.583 84.5119 652.68 84.4469 652.756 84.3539C652.971 84.0899 652.935 83.6979 652.661 83.4779C652.49 83.3389 652.267 83.3089 652.072 83.3759C651.966 83.4119 651.869 83.4779 651.793 83.5709C651.573 83.8449 651.617 84.2339 651.888 84.4459C652.059 84.5849 652.282 84.6159 652.477 84.5489ZM650.064 83.4049C650.325 83.3149 650.565 83.1529 650.752 82.9219C651.279 82.2699 651.178 81.3059 650.518 80.7809C650.098 80.4409 649.547 80.3649 649.068 80.5299C648.806 80.6209 648.564 80.7839 648.378 81.0149C647.851 81.6669 647.959 82.6279 648.611 83.1549C649.037 83.4939 649.586 83.5689 650.064 83.4049ZM653.649 81.4429C653.862 81.3699 654.058 81.2369 654.21 81.0459C654.639 80.5179 654.552 79.7389 654.025 79.3099C653.679 79.0339 653.233 78.9709 652.845 79.1039C652.634 79.1769 652.44 79.3089 652.288 79.4939C651.862 80.0299 651.948 80.8089 652.476 81.2379C652.82 81.5129 653.263 81.5759 653.649 81.4429ZM656.914 79.8419C657.021 79.8049 657.12 79.7389 657.196 79.6469C657.41 79.3829 657.364 78.9849 657.093 78.7729C656.924 78.6349 656.704 78.6039 656.511 78.6699C656.403 78.7069 656.304 78.7759 656.228 78.8729C656.013 79.1369 656.056 79.5259 656.32 79.7409C656.491 79.8799 656.717 79.9099 656.914 79.8419ZM653.701 77.5739C653.885 77.5109 654.054 77.3959 654.184 77.2319C654.56 76.7629 654.484 76.0879 654.026 75.7169C653.725 75.4759 653.338 75.4209 653 75.5369C652.813 75.6019 652.641 75.7179 652.507 75.8849C652.137 76.3439 652.212 77.0189 652.673 77.3969C652.974 77.6349 653.363 77.6909 653.701 77.5739ZM508.691 346.498C508.501 347.29 508.234 348.431 507.512 349.645C507.158 350.245 506.661 350.722 506.05 351.032C506.674 349.488 507.61 347.96 508.691 346.498ZM476.578 372.674C476.698 372.64 476.822 372.614 476.947 372.596C476.529 372.748 476.254 372.983 476.077 373.259C475.346 373.461 474.617 373.621 473.887 373.732C474.622 373.471 475.327 373.096 475.979 372.855C476.099 372.835 476.219 372.805 476.337 372.765C476.395 372.744 476.454 372.722 476.511 372.696L476.578 372.674ZM701.41 384.761C701.512 385.296 701.621 385.828 701.732 386.367C701.398 385.756 701.354 385.218 701.41 384.761ZM1054 347.326C1042.72 313.517 1010.66 288.599 979.13 274.437C974.835 272.515 970.525 270.621 966.214 268.745C930.427 253.201 892.839 238.566 862.549 213.302C857.099 209.01 851.85 204.509 846.753 199.849C847.262 199.17 847.705 198.44 848.055 197.683C850.892 196.498 853.818 195.37 856.802 194.342C864.706 191.62 873.031 189.605 881.276 189.109C881.082 189.721 882.297 190.995 880.951 192.697C880.68 193.038 880.28 193.317 879.757 193.522L879.726 193.672L879.903 193.802C880.358 193.857 880.976 193.874 881.514 193.688C882.066 193.498 882.532 193.096 882.648 192.303C882.649 192.427 882.653 192.557 882.647 192.683L882.635 192.745C882.6 192.93 882.59 193.116 882.601 193.293C882.333 195.227 881.112 197.794 884.261 199.385C885.394 199.959 886.357 200.043 887.083 199.792C888.086 199.447 888.639 198.465 888.573 197.256C888.882 197.208 889.179 197.139 889.441 197.048C889.704 196.958 889.934 196.846 890.111 196.71C891.257 195.845 892.334 193.121 890.91 191.671C889.875 190.632 888.422 189.72 887.008 189.332C886.469 189.179 885.903 189.118 885.337 189.106L885.422 188.995C889.689 189.012 893.913 189.481 898.017 190.512C907.174 192.841 916.625 189.257 928.5 193.557C932.675 195.059 937.017 196.734 941.305 197.892C939.335 194.186 932.625 192.707 928.862 192.112C925.81 191.643 922.777 190.986 919.767 190.256C913.954 188.888 905.383 185.193 899.348 186.85C899.067 186.848 898.714 186.854 898.395 186.864C882.149 187.496 864.528 186.272 848.843 191.483C848.632 190.582 848.263 189.677 847.715 188.784C844.962 184.318 839.512 183.771 835.33 185.211C834.428 185.521 833.586 185.924 832.842 186.4C823.245 176.634 814.115 166.401 805.105 156.037C799.509 149.592 794.214 142.967 789.05 136.291C789.932 131.058 786.879 125.38 780.283 124.043C780.046 124.001 779.816 123.956 779.596 123.916C776.241 119.497 772.895 115.101 769.504 110.745C770.407 110.707 771.271 110.723 772.062 110.838C773.115 110.987 774.182 110.839 775.244 110.473C779.629 108.964 783.913 103.736 786.584 100.257C789.892 95.9309 793.303 82.6019 778.489 78.8099C771.903 77.1219 769.08 77.1429 767.347 77.7399C766.544 78.0159 765.975 78.4149 765.375 78.8269C764.774 79.2379 764.14 79.6619 763.206 79.9839C762.561 80.2059 761.773 80.3789 760.754 80.4669L748.523 82.3989C748.495 82.4029 748.468 82.4079 748.442 82.4169C748.346 82.4499 748.272 82.5229 748.226 82.6169C748.17 82.7439 748.174 82.8749 748.245 82.9819C748.731 83.7729 749.656 85.4519 750.324 87.8229C745.677 82.7679 740.807 77.9059 735.629 73.2979C735.782 72.8079 735.659 72.2809 735.294 71.8939C732.695 69.1399 728.049 63.5139 725.909 56.5559C722.839 46.6069 725.732 28.3459 705.56 29.4209C702.65 29.5729 700.065 30.0749 697.808 30.8519C690.965 33.2079 687.137 38.0999 686.385 43.4879C668.588 36.6939 649.724 32.7689 630.706 30.6979C600.098 26.6219 572.496 12.9319 550.273 -8.42108C533.749 -24.4471 520.627 -43.4441 509.389 -63.4701L493.422 -57.972C505.584 -35.383 520.633 -14.3171 539.786 2.89291C549.467 11.4899 560.004 18.7369 571.226 24.5659C598.772 50.1069 603.057 59.0509 601.307 67.6129C600.469 67.0019 599.464 66.1929 598.526 65.0039C597.866 64.1659 597.486 63.1819 597.458 62.1189C597.452 62.0049 597.336 61.9299 597.162 61.9309C597.102 61.9309 597.043 61.9419 596.989 61.9599C596.894 61.9929 596.815 62.0509 596.782 62.1199C596.123 63.4699 595.988 64.5399 596.142 65.3959C595.145 64.8479 594.108 64.4039 593.029 64.1229C590.202 63.3949 586.792 63.5119 583.979 64.2909C583.888 64.3169 583.798 64.3439 583.71 64.3739C580.03 65.6419 579.264 71.2039 580.35 73.7729C580.696 74.5859 581.49 75.4529 582.453 76.2349C580.194 79.7219 581.773 83.8759 587.796 84.1969C589.139 84.2689 590.243 84.1179 591.158 83.8029C595.005 82.4789 595.527 78.2399 596.707 75.3319C596.894 75.0369 597.062 74.7069 597.186 74.3499L597.227 74.2289C597.356 74.0019 597.48 73.7859 597.613 73.5749C597.05 74.9829 597.381 76.0909 598.074 76.9509C595.54 83.6439 592.954 92.5839 595.186 108.322C595.945 113.765 596.918 119.731 598.817 124.889C599.55 119.485 598.349 113.12 596.629 107.982C586.995 79.0889 627.272 75.8549 583.607 30.3099C599.389 36.7909 620.409 58.6089 624.871 77.2269C619.29 81.0399 620.067 90.4909 626.023 93.6409C626 97.0259 625.85 100.405 625.59 103.773C622.52 110.18 619.701 116.691 616.392 122.983C613.88 127.77 608.114 138.722 602.919 140.899C599.491 142.335 596.086 143.838 592.666 145.321C583.048 149.541 575.192 156.796 566.733 162.854C562.941 165.58 558.952 169.051 556.482 173.055C560.183 170.038 563.705 166.696 567.242 163.489C573.609 157.738 581.382 154.053 588.826 149.897C588.933 149.992 589.043 150.07 589.157 150.138C588.667 150.463 588.223 150.831 587.835 151.261C586.809 152.408 586.025 154.04 585.702 155.546C585.251 157.642 587.755 159.447 589.257 159.565C589.61 159.597 590.037 159.515 590.484 159.361C591.027 159.174 591.6 158.88 592.104 158.553C593.214 159.339 594.272 159.505 595.074 159.23C596.068 158.887 596.668 157.863 596.488 156.489C596.14 153.777 596.444 154.035 596.694 153.157C596.816 152.743 596.45 152.423 595.944 152.152C596.396 151.979 596.803 151.7 597.104 151.447C597.163 151.402 597.2 151.315 597.19 151.236L597.075 151.119C596.488 151.238 595.976 151.216 595.543 151.059C593.331 150.294 593.764 148.386 593.177 148.027C593.095 147.97 592.983 147.978 592.839 148.028C592.645 148.095 592.393 148.236 592.075 148.398C591.756 148.559 591.366 148.745 590.906 148.903C590.697 148.975 590.473 149.041 590.235 149.097C591.371 148.442 592.491 147.784 593.598 147.089C596.726 145.145 599.986 143.411 603.371 141.949C610.493 138.845 621.085 119.633 624.543 113.034C623.508 119.979 621.924 126.866 619.727 133.65C613.536 152.337 603.319 169.231 592.225 185.378C590.96 185.773 589.699 186.187 588.445 186.619C579.909 189.558 571.627 193.336 563.817 197.81C557.265 201.585 550.729 205.983 545.324 211.411C544.496 210.639 543.273 209.532 542.268 207.79C541.743 206.864 541.506 205.84 541.629 204.781C541.64 204.67 541.533 204.575 541.36 204.552C541.276 204.542 541.19 204.552 541.118 204.577C541.049 204.6 540.992 204.639 540.961 204.69C540.107 205.924 539.824 206.972 539.857 207.836C538.951 207.148 537.987 206.556 536.958 206.133C534.266 205.005 530.868 204.63 527.973 205C527.656 205.04 527.353 205.111 527.065 205.21C523.705 206.367 522.36 211.315 523.021 213.856C523.252 214.718 523.908 215.689 524.752 216.603C522.01 219.719 522.983 224.058 528.891 225.244C530.628 225.591 532.006 225.498 533.127 225.112C536.443 223.97 537.515 220.26 538.98 217.757C539.216 217.486 539.425 217.182 539.604 216.839L539.666 216.728C539.819 216.526 539.974 216.332 540.138 216.136C539.719 216.858 539.582 217.542 539.637 218.158C539.355 218.56 539.082 218.968 538.818 219.373C537.369 221.4 535.864 223.387 534.309 225.343L525.888 236.425C522.972 240.262 517.135 248.498 512.272 250.173C512.161 250.211 512.05 250.246 511.939 250.277C511.935 250.279 511.931 250.28 511.927 250.282C510.178 250.884 504.066 256.367 502.609 257.734C499.586 260.584 494.746 264.463 493.652 268.695C496.454 264.94 499.89 261.659 503.288 258.458C504.344 257.45 511.123 251.285 512.108 250.814C512.355 250.761 512.597 250.692 512.837 250.609C513.713 250.307 514.536 249.83 515.303 249.326C516.645 248.451 517.884 247.446 519.081 246.39C527.869 238.748 534.029 229.973 539.918 220.076C540.001 219.932 540.085 219.795 540.171 219.658C540.778 220.63 541.787 221.381 542.583 221.867C542.686 221.928 542.842 221.945 542.976 221.899C542.99 221.894 543.004 221.888 543.017 221.882C543.159 221.817 543.213 221.707 543.153 221.604C542.573 220.64 542.295 219.712 542.293 218.845C542.277 214.409 545.951 214.002 546.238 212.722C546.263 212.582 546.223 212.439 546.117 212.277C556.824 201.733 573.986 194.814 587.422 190.188C588.075 189.963 588.718 189.743 589.353 189.529C579.167 204.167 568.507 219.008 559.165 234.536C556.379 233.189 553.835 233.181 551.643 233.936C546.272 235.785 543.019 242.209 543.526 244.702C544.426 249.09 545.962 252.161 548.165 254.648C547.724 255.551 547.293 256.459 546.865 257.374C543.781 253.837 540.447 250.675 537.116 250.402C535.357 250.256 533.374 250.601 531.402 251.28C527.161 252.74 522.97 255.741 521.15 258.707C517.595 264.497 516.453 273.601 529.237 273.583C533.841 273.575 537.428 273.034 540.702 272.063C539.519 275.294 538.423 278.562 537.451 281.877C532.125 286.791 531.433 293.775 533.439 299.623C533.337 300.237 533.244 300.855 533.156 301.463C532.539 305.738 532.161 309.963 531.987 314.16C526.82 322.173 522.062 330.871 515.185 337.491C511.235 341.271 505.751 347.023 504.265 352.728C502.114 360.991 505.284 359.429 497.769 362.495C492.035 364.833 486.146 369.073 480.38 371.678C480.343 371.212 480.333 370.654 480.439 370.031C480.523 369.507 480.756 369.03 481.15 368.663L481.113 368.486L480.915 368.414C480.841 368.435 480.769 368.458 480.701 368.481C480.104 368.687 479.723 368.974 479.487 369.277C479.356 368.728 479.163 368.192 478.901 367.696C478.217 366.404 477.017 365.173 475.779 364.386C475.067 363.939 474.236 363.957 473.463 364.223C472.364 364.602 471.385 365.482 471.036 366.242C470.847 366.654 470.793 367.242 470.827 367.867C470.634 367.898 470.45 367.944 470.277 368.004C468.601 368.581 467.936 370.415 469.678 372.539C470.296 373.301 470.924 373.712 471.543 373.903C471.121 373.9 470.708 373.877 470.296 373.829C466.412 373.397 463.895 373.991 461.572 374.791C461.044 374.972 460.527 375.164 460.005 375.357C459.468 375.557 458.927 375.758 458.367 375.951C457.001 376.422 455.525 376.84 453.712 377.054C450.895 377.388 447.942 377.802 445.183 378.422C447.791 379.357 451.315 378.655 453.887 377.853C458.684 376.341 463.688 375.981 468.695 375.966C470.514 375.975 472.992 375.403 475.822 374.51C475.852 374.905 475.959 375.289 476.066 375.599L476.23 375.741L476.372 375.675C476.453 375.119 476.646 374.673 476.918 374.332C477 374.237 477.078 374.153 477.156 374.068C477.349 374.004 477.543 373.938 477.739 373.87C478.274 373.686 478.819 373.491 479.366 373.29C479.746 373.309 480.062 373.355 480.274 373.282C480.321 373.266 480.361 373.244 480.397 373.216C480.483 373.154 480.506 373.03 480.508 372.865C487.77 370.115 496.022 366.264 501.15 364.498C501.308 364.444 501.464 364.391 501.617 364.341C499.346 371.414 497.152 378.569 494.257 385.412C493.459 387.098 482.582 398.671 483.253 403.138C484.017 400.538 487.326 396.096 488.949 393.853C489.798 392.677 494.31 386.524 494.778 385.678C498.321 378.174 502.705 371.05 504.227 362.765C504.7 360.109 505.084 357.433 505.186 354.731C505.229 353.66 505.476 352.576 505.87 351.49L506.023 351.578C506.733 351.647 507.304 351.583 507.768 351.44C507.662 352.235 507.637 353.028 507.734 353.812C507.984 355.906 508.962 358.195 510.231 359.889C511.461 361.543 513.854 361.567 515.686 360.937C516.467 360.668 517.146 360.28 517.59 359.848C518.363 359.095 518.895 357.475 519.117 355.986C519.355 355.929 519.582 355.863 519.796 355.789C523.235 354.605 523.627 351.399 520.941 349.604C517.826 347.513 518.369 347.434 517.685 346.382C517.381 345.909 516.783 345.972 516.093 346.21C516.053 346.224 516.013 346.238 515.972 346.253C516.203 345.629 516.276 344.951 516.29 344.418C516.296 344.317 516.239 344.196 516.144 344.138C516.086 344.094 516.029 344.081 515.985 344.096C515.96 344.104 515.939 344.122 515.924 344.147C515.519 344.865 515.03 345.363 514.486 345.675C514.194 345.841 513.916 345.966 513.652 346.057C511.678 346.737 510.408 345.548 509.577 345.375C511.709 342.767 514.243 340.441 516.296 338.752C522.502 333.634 527.437 326.89 531.855 320.034C531.812 342.137 536.771 363.374 540.524 385.185C540.342 385.71 540.108 386.278 539.787 386.859C539.358 387.626 538.732 388.229 537.941 388.593C537.855 388.631 537.831 388.754 537.89 388.875C537.943 389.005 538.057 389.098 538.159 389.104C538.968 389.156 539.618 389.067 540.139 388.888C540.411 388.794 540.648 388.675 540.853 388.539C540.754 389.474 540.747 390.409 540.886 391.319C541.081 392.63 541.527 393.996 542.142 395.279C542.563 398.156 542.947 401.046 543.287 403.951C546.595 436.722 525.393 461.04 526.538 491.155C530.095 470.237 540.437 451.211 543.757 430.302C545.12 421.526 545.649 412.658 545.023 403.791C544.869 402.118 544.704 400.441 544.542 398.771C545.999 399.926 548.183 399.858 549.95 399.249C550.922 398.914 551.768 398.416 552.298 397.867C552.811 397.344 553.217 396.461 553.504 395.47C554.378 395.628 555.203 395.576 555.917 395.33C557.965 394.625 559.097 392.331 557.841 388.858C555.881 383.406 551.448 384.875 548.244 384.921C547.955 384.872 547.651 384.853 547.328 384.873L547.215 384.879C547.009 384.859 546.809 384.829 546.608 384.799C546.973 384.791 547.294 384.734 547.577 384.637C549.311 384.04 549.602 381.936 549.604 380.622C549.606 380.505 549.538 380.38 549.431 380.31C549.367 380.26 549.304 380.245 549.254 380.262C549.224 380.273 549.199 380.295 549.182 380.329C548.745 381.148 548.206 381.739 547.592 382.115C547.221 382.341 546.867 382.506 546.53 382.622C544.938 383.17 543.732 382.619 542.833 382.226C540.249 357.479 537.786 332.871 539.056 307.878C541.997 310.234 545.642 311.3 549.417 310.132C549.683 310.05 549.945 309.964 550.199 309.876C563.467 305.309 562.876 292.843 559.909 285.473C557.386 279.199 557.082 273.376 557.057 271.625C557.051 271.512 556.998 271.406 556.896 271.35C556.807 271.296 556.714 271.286 556.623 271.317C556.608 271.322 556.593 271.329 556.577 271.336L543.324 278.121C544.041 275.43 544.84 272.785 545.725 270.177C548.272 269.036 550.865 267.647 553.867 266.052C553.965 266.002 554.018 265.917 554.04 265.811C554.051 265.7 554.018 265.604 553.941 265.523C552.564 264.214 551.047 262.374 549.436 260.427C549.902 259.334 550.373 258.255 550.861 257.179C552.595 258.572 554.615 259.833 556.926 261.151C557.014 261.202 557.109 261.209 557.198 261.179C557.234 261.166 557.271 261.147 557.304 261.12C559.103 259.584 573.7 246.533 562.871 237.05C562.577 236.797 562.288 236.557 562.005 236.333C571.882 220.225 583.838 205.094 595.483 189.829C618.214 159.974 634.393 132.72 635.092 94.4899C637.149 105.498 637.018 116.822 634.547 128.035C630.429 144.803 628.777 162.257 632.201 179.3C634.571 191.051 639.184 201.427 644.735 211.315C640.631 217.715 641.991 225.454 653.477 236.345C658.198 240.821 661.698 242.497 664.285 242.746C665.921 245.436 667.526 248.153 669.06 250.927C669.997 252.619 670.925 254.306 671.847 256.003C670.498 255.588 669.006 255.584 667.672 256.043C665.975 256.627 664.534 257.961 663.963 260.155C662.257 266.687 667.293 270.568 668.747 271.529C668.881 271.614 669.042 271.63 669.185 271.581C669.265 271.553 669.339 271.504 669.4 271.436C671.365 269.157 674.669 266.285 675.726 263.287C676.613 264.997 677.483 266.712 678.34 268.432C675.56 269.951 672.705 272.618 670.879 274.006C670.759 274.089 670.694 274.21 670.685 274.354C670.669 274.5 670.712 274.625 670.808 274.733C672.195 276.27 677.29 281.451 681.957 280.257C681.297 280.955 680.665 281.684 680.063 282.428C677.613 280.877 674.704 280.03 671.957 278.936C671.843 278.895 671.726 278.893 671.614 278.931C671.589 278.94 671.563 278.951 671.538 278.965C671.398 279.037 671.312 279.15 671.282 279.3C670.846 281.366 669.597 288.484 672.216 292.636C672.527 293.131 672.892 293.617 673.307 294.077C671.09 299.1 669.305 304.372 667.295 309.3C667.222 309.473 667.148 309.664 667.095 309.822C664.937 312.861 665.258 318.398 664.839 321.928C664.632 323.749 664.386 325.576 664.023 327.377C663.591 329.598 663.053 333.648 664.716 335.503C664.949 332.871 664.898 330.106 664.906 327.469C664.924 319.966 668.846 315.412 669.408 309.827C669.933 304.733 671.864 299.841 674.533 295.289C677.191 297.595 680.809 299.058 683.204 298.234C684.29 297.86 685.124 297.016 685.503 295.566C686.737 290.806 685.516 287.668 682.574 284.495C683.27 283.71 683.973 282.948 684.685 282.208C692.923 301.887 695.774 317.122 697.304 334.347L697.26 334.362C697.256 334.364 697.253 334.364 697.249 334.366C696.678 334.562 696.838 336.459 695.559 338.63C695.16 339.296 694.602 339.81 693.887 340.106C693.816 340.139 693.794 340.245 693.84 340.354C693.88 340.472 693.983 340.552 694.069 340.564C694.776 340.626 695.348 340.561 695.811 340.418C695.705 341.214 695.684 342.014 695.777 342.791C696.023 344.895 697.006 347.174 698.275 348.867L698.352 348.972C698.635 353.655 698.901 358.576 699.222 363.824C699.392 366.622 699.569 369.41 699.769 372.198C700.019 375.637 700.435 379.144 701.035 382.661C700.483 382.57 699.694 382.437 698.833 381.999C698.355 381.759 697.973 381.395 697.734 380.916C697.712 380.875 697.658 380.856 697.594 380.878C697.584 380.882 697.572 380.886 697.561 380.893C697.482 380.928 697.431 380.996 697.427 381.055C697.414 381.811 697.584 382.33 697.838 382.68C697.264 382.646 696.694 382.669 696.142 382.768C695.788 382.836 695.43 382.933 695.071 383.056C693.977 383.433 692.9 384.05 692.059 384.769C690.516 386.093 691.358 388.899 692.422 389.854C692.756 390.152 693.304 390.376 693.91 390.531C693.633 392.518 695.106 394.033 697.721 393.133C697.822 393.098 697.924 393.06 698.029 393.018C701.299 391.702 700.307 389.038 700.207 387.091C700.227 386.911 700.23 386.728 700.213 386.536L700.208 386.471C700.214 386.345 700.227 386.217 700.244 386.096C700.31 387.27 701.198 387.667 702.03 387.784C705.512 403.528 712.786 418.949 725.236 428.847C717.752 419.584 711.952 409.452 708.22 398.112C705.006 388.295 702.574 374.279 701.286 363.658C700.81 359.182 700.531 354.679 700.341 350.17C701.44 350.423 702.683 350.277 703.737 349.914C704.517 349.646 705.193 349.259 705.634 348.827C706.409 348.08 706.938 346.453 707.163 344.972C707.397 344.915 707.619 344.851 707.83 344.778C711.277 343.591 711.673 340.379 708.985 338.582C705.873 336.499 706.408 336.422 705.728 335.36C705.425 334.887 704.827 334.951 704.137 335.188C704.097 335.202 704.057 335.216 704.016 335.231C704.246 334.607 704.319 333.93 704.336 333.404C704.34 333.295 704.284 333.182 704.187 333.117C704.132 333.078 704.076 333.066 704.032 333.081C704.007 333.09 703.985 333.107 703.97 333.133C703.562 333.843 703.076 334.349 702.531 334.661C702.242 334.827 701.965 334.952 701.7 335.043C701.04 335.27 700.456 335.286 699.941 335.198C699.638 320.911 699.221 306.63 695.61 292.788C692.445 280.262 687.54 268.344 681.007 257.283C685.619 257.561 691.378 255.364 698.086 254.631C699.861 254.439 701.454 254.074 702.863 253.589C710.533 250.948 712.783 244.742 709.431 243.434C705.455 241.888 691.554 244.99 684.328 243.573C678.908 242.508 676.299 239.005 675.327 237.309C675.259 237.184 675.123 237.123 674.982 237.147C674.964 237.15 674.946 237.155 674.93 237.16C674.817 237.199 674.737 237.298 674.72 237.419C674.321 239.901 673.586 242.78 673.253 245.578C672.019 243.889 670.78 242.21 669.53 240.519C670.556 239.233 670.916 237.878 670.913 237.871C667.603 230.514 666.342 231.453 659.662 226.082C653.878 221.428 656.062 203.669 650.668 205.527C650.077 205.73 649.395 206.169 648.602 206.887C648.123 207.316 647.675 207.743 647.242 208.189C642.088 199.023 638.062 189.296 636.245 178.552C633.547 162.133 636.077 145.476 640.715 129.643C642.211 124.133 643.196 118.576 643.664 113.006C646.474 117.297 651.275 119.22 654.825 117.998C655.238 117.855 655.634 117.671 656.009 117.442C657.889 119.668 659.765 121.879 661.569 124.098C666.205 129.767 672.977 132.72 678.611 137.188C681.134 139.192 684.437 141.159 687.606 141.851C685.111 139.738 681.979 137.977 679.092 136.452C674.408 133.953 670.898 129.943 667.151 126.23C667.647 126.496 668.672 126.788 669.707 127.661C670.138 128.025 670.439 128.491 670.57 129.04C670.583 129.102 670.658 129.126 670.741 129.105C670.756 129.103 670.771 129.099 670.786 129.094C670.853 129.071 670.908 129.022 670.918 128.971C671.049 128.463 671.079 128.048 671.034 127.7C671.596 127.87 672.155 127.983 672.726 128.01C673.835 128.066 675.054 127.859 676.162 127.478C676.598 127.327 677.017 127.15 677.406 126.951C679.317 125.979 679.124 122.9 678.265 121.651C677.819 121.004 676.719 120.425 675.679 120.09C675.514 117.726 674.002 116.674 672.527 117.182C672.105 117.327 671.686 117.599 671.303 118.005C670.026 119.356 669.624 119.595 669.228 119.732C669.168 119.752 669.108 119.77 669.045 119.79C668.992 119.805 668.936 119.821 668.878 119.841C668.794 119.87 668.702 119.906 668.597 119.952C668.194 120.124 668.186 120.605 668.298 121.17C667.876 120.927 667.393 120.796 667.01 120.713L666.795 120.787L666.777 120.95C667.235 121.321 667.543 121.735 667.701 122.169C668.507 124.367 666.75 125.236 666.846 125.922L666.849 125.929C665.65 124.749 664.414 123.606 663.109 122.552C661.766 121.479 660.493 120.323 659.274 119.109C658.488 118.314 657.737 117.499 657.008 116.677C657.125 116.562 657.236 116.45 657.348 116.32C662.327 110.733 665.656 107.407 658.441 99.9749C653.092 94.4679 651.022 88.5509 650.305 85.8659C650.23 85.5789 650.019 85.3709 649.724 85.3069C649.578 85.2739 649.435 85.2819 649.303 85.3269C649.175 85.3709 649.058 85.4509 648.961 85.5609C646.462 88.4939 644.717 91.0519 643.491 94.1819L643.23 93.5699C643.015 91.9599 642.767 90.3529 642.465 88.7559C644.337 86.3529 645.28 83.8649 645.652 82.7129C645.769 82.3339 645.59 81.9329 645.235 81.7659C643.692 81.0509 641.97 80.0999 640.145 79.1679C639.384 76.6219 638.508 74.0999 637.523 71.5989C637.187 70.7649 636.838 69.9439 636.477 69.1349C639.894 72.8719 645.471 76.2189 648.459 78.4679C648.638 78.6039 648.846 78.6569 649.063 78.6149C649.107 78.6079 649.15 78.5979 649.19 78.5839C649.355 78.5269 649.485 78.4159 649.586 78.2619C651.496 75.2269 658.272 63.3229 651.406 57.1009C648.324 54.3049 644.23 54.0579 640.733 55.2619C637.365 56.4219 634.55 58.9289 633.728 61.7999C633.585 62.2949 633.518 62.7979 633.533 63.2959C628.579 54.4499 621.988 46.7689 614.882 39.4159C619.759 40.2959 624.699 40.9479 629.698 41.3659C643.843 42.2829 658.009 44.1919 671.746 47.6609C670.523 47.8309 669.4 48.0939 668.362 48.4519C664.368 49.8269 661.619 52.5819 659.195 56.5819C655.889 62.0139 656.039 68.5179 655.392 74.7679C655.375 75.0049 655.449 75.2189 655.606 75.3879C655.773 75.5619 655.983 75.6459 656.225 75.6289C658.214 75.4949 663.099 75.0219 667.777 73.4109C670.824 72.3619 673.784 70.8299 675.798 68.5919C680.287 63.6199 682.547 54.2379 679.589 49.8409C682.436 50.7009 685.253 51.6389 688.045 52.6499C689.125 54.7559 690.697 56.7579 692.769 58.5299C704.694 68.7739 702.561 69.0049 705.076 73.9599C706.23 76.2229 708.671 76.0469 711.466 75.0839C712.852 74.6069 714.324 73.9369 715.772 73.2739C717.219 72.6159 718.642 71.9609 719.926 71.5189C720.427 71.3459 720.908 71.2059 721.359 71.1099C721.773 71.0179 722.185 70.9669 722.588 70.9359C726.38 73.7249 730.004 76.6959 733.476 79.8029C732.78 79.5549 732.031 79.2269 731.227 78.8099C728.019 77.1559 725.507 76.9319 723.308 77.6889C719.556 78.9809 716.712 83.1319 712.865 87.9239C706.752 95.5189 711.897 93.9619 714.584 109.608C717.279 125.252 729.937 120.002 735.833 118.731C736.127 118.668 736.418 118.586 736.703 118.488C742.129 116.62 745.828 108.751 745.669 105.692C745.501 102.472 747.318 95.1579 742.214 89.5919C741.281 88.5839 740.732 87.5179 740.467 86.4609C744.061 90.0869 747.5 93.8649 750.817 97.7679C750.02 104.061 748.302 110.342 752.911 111.835C755.46 112.667 758.669 112.321 761.915 111.798C765.093 116.087 768.178 120.466 771.211 124.887C767.698 126.915 766.1 131.122 764.593 135.787L763.853 142.605C763.837 142.726 763.893 142.84 763.994 142.895C765.223 143.619 773.008 147.862 780.94 145.131C781.637 144.891 782.334 144.598 783.028 144.243C783.296 144.11 783.551 143.964 783.804 143.811C787.975 150.17 792.136 156.523 796.385 162.747C801.394 170.055 806.791 177.023 812.572 183.645C811.349 183.535 810.278 183.659 809.376 183.969C806.641 184.911 805.468 187.573 806.36 190.688C807.951 196.217 806.688 198.642 807.403 201.005C807.89 202.612 809.787 202.653 812.077 202.781C815.965 202.994 819.52 204.52 823.182 205.753C823.254 205.773 823.33 205.772 823.4 205.748C823.418 205.742 823.436 205.734 823.453 205.725C823.541 205.67 823.59 205.596 823.614 205.496C823.843 204.27 824.511 200.142 824.072 195.868C825.41 197.191 826.769 198.498 828.147 199.79C827.988 201.992 827.91 204.066 827.711 205.695C827.7 205.782 827.723 205.873 827.78 205.944C827.838 206.015 827.917 206.054 828.011 206.063C828.896 206.138 831.445 206.276 834.96 205.932C835.608 206.494 836.255 207.055 836.915 207.605C833.6 208.746 830.444 209.601 829.306 209.894C829.297 209.897 829.288 209.899 829.28 209.902C829.186 209.934 829.113 210.001 829.078 210.096C829.047 210.198 829.05 210.304 829.116 210.397L833.321 216.76C837.782 223.505 842.214 222.946 849.155 222.339C850.004 222.266 850.831 222.081 851.622 221.808C852.438 221.527 853.217 221.154 853.946 220.714C854.62 221.184 855.301 221.651 855.982 222.119C866.108 229.036 864.794 228.935 875.885 234.025L884.617 244.014C886.814 245.983 888.897 247.932 890.902 249.917C890.089 250.397 889.028 251.026 887.652 251.5C887.32 251.614 886.97 251.72 886.6 251.812C885.519 252.076 884.425 252.015 883.41 251.589C883.374 251.575 883.334 251.576 883.295 251.59C883.222 251.615 883.149 251.684 883.099 251.787C883.031 251.95 883.038 252.138 883.121 252.233C883.77 253.017 884.405 253.542 885.013 253.869C884.097 254.564 883.257 255.34 882.557 256.209C880.66 258.588 879.307 261.877 878.846 264.877C878.2 269.046 883.309 272.299 886.282 272.373C886.833 272.383 887.466 272.253 888.132 272.024C889.334 271.61 890.643 270.872 891.76 270.057C893.914 271.4 895.911 271.654 897.427 271.132C899.483 270.424 900.654 268.288 900.134 265.506C899.381 261.521 899.549 260.811 899.847 259.949C900.795 261.167 901.72 262.417 902.632 263.721C905.283 266.433 907.507 269.606 909.091 273.056C912.1 279.518 918.763 283.449 921.282 290.211C922.334 293.052 924.145 296.656 926.439 298.69C926.399 295.6 924.434 291.884 922.576 289.485C918.181 283.798 917.384 275.965 912.06 270.912C909.274 268.287 906.791 265.369 904.372 262.396C903.041 260.138 901.841 257.876 900.634 255.665L900.766 255.545C900.871 255.443 900.934 255.265 900.905 255.109C900.884 254.952 900.787 254.861 900.676 254.899C900.531 254.933 900.403 254.969 900.262 254.992C897.233 249.479 894.061 244.297 888.537 240.196C913.521 251.608 940.156 259.875 964.744 271.91C980.803 280.062 1001.55 291.982 1015.23 302.723C1031.01 315.149 1043.68 330.156 1054 347.326Z"
                fill="white"
              />
              <path
                d="M568.022 63.5547C572.954 73.6087 578.586 83.1197 587.074 90.6897C591.938 94.9757 597.231 98.5847 602.86 101.483C609.139 107.261 614.824 113.734 618.526 121.495C619.144 122.806 619.697 124.147 620.166 125.519C622.101 131.136 625.753 136.195 626.621 142.158C627.011 144.882 627.51 147.867 628.471 150.449C628.828 147.739 628.215 144.557 627.345 141.985C625.406 136.244 625.001 130.033 621.829 124.74C617.737 117.953 613.967 110.589 609.071 104.337C616.366 107.301 624.128 109.142 632.176 109.787C646.051 110.63 659.982 113.379 672.228 120.205C692.284 131.506 703.28 151.948 715.892 170.255C723.961 181.944 734.072 191.934 745.849 199.875C762.426 211.222 782.493 215.912 800.416 224.602C808.472 228.654 818.889 234.583 825.758 239.935C833.683 246.128 840.057 253.619 845.262 262.198C839.549 245.286 823.445 232.87 807.624 225.839C805.47 224.883 803.308 223.945 801.144 223.013C776.325 212.338 760.747 206.679 740.584 188.191C748.608 184.65 758.224 181.834 766.842 183.963C771.432 185.114 776.157 183.303 782.113 185.429C784.207 186.175 786.387 187.006 788.534 187.575C787.54 185.723 784.179 184.995 782.294 184.707C780.761 184.476 779.244 184.153 777.735 183.794C774.819 183.122 770.521 181.288 767.499 182.128C767.36 182.125 767.181 182.13 767.025 182.136C757.539 182.541 747.111 181.685 738.396 186.148C732.003 180.075 726.072 173.531 720.242 166.877C705.071 149.544 694.302 129.519 673.979 117.211C661.444 109.629 647.136 105.958 632.663 104.442C623.066 103.199 614.053 100.072 605.914 95.2967C636.425 105.657 662.643 100.607 692.809 91.1057C726.263 80.5287 759.66 68.6167 794.973 77.9137C795.934 78.1727 796.894 78.4367 797.851 78.7107C825.715 86.4657 850.819 99.9207 876.838 112.171C883.688 115.197 890.871 117.309 898.216 118.731C915.739 122.069 933.781 119.298 951.379 122.45C927.832 112.947 902.497 122.814 877.461 110.838C855.744 100.066 836.709 85.8857 814.193 77.8217C820.889 76.2787 827.647 74.2897 833.474 70.8347C837.556 68.4017 844.511 65.0607 849.315 66.5827C851.484 67.2707 853.718 67.7317 855.959 68.1157C862.961 69.2757 869.858 67.8297 876.818 67.1627C877.622 67.0337 883.791 65.2157 884.965 64.8777C887.208 64.2337 891.676 62.8737 893.952 63.0157C890.6 61.2017 878.318 66.5237 876.755 66.6737C870.509 67.0177 864.209 66.7127 857.953 66.4967C862.499 60.7017 874.552 49.3907 876.562 43.7137C878.002 39.7497 879.72 35.8867 882.285 32.5087C883.656 30.6997 885.216 28.1097 885.225 25.7727C883.941 27.7867 882.77 30.0087 881.704 32.1477C879.262 37.0397 875.975 37.8687 874.411 44.3727C872.655 51.6287 863.142 56.7407 857.586 62.9157C853.006 68.0027 855.155 65.9337 847.985 65.2827C843.039 64.8337 836.914 67.5387 832.79 69.5907C825.578 73.1537 817.324 74.4447 809.498 76.2487C806.122 75.1957 802.663 74.2877 799.099 73.5567C763.645 66.2257 728.184 77.0667 694.317 86.1567C703.537 74.5587 717.585 58.5337 732.642 55.6837C742.172 53.8437 750.886 51.4617 759.454 46.6807C760.629 46.0297 761.785 45.3327 762.855 44.5187C763.642 43.9277 764.424 43.2577 764.951 42.4137C765.606 41.7617 772.431 38.1517 773.528 37.5967C777.038 35.8217 780.62 34.0337 784.392 32.8827C780.723 32.5427 776.274 35.2697 773.152 36.8547C771.647 37.6207 765.529 40.9187 764.572 42.1237C762.056 45.6327 753.573 47.9857 749.611 49.2287L738.417 52.7437C736.428 53.4157 734.423 54.0447 732.402 54.6117C723.286 56.7537 715.217 62.3097 708.172 68.2767C701.541 73.9177 695.47 80.3037 690.202 87.2527C674.237 91.4427 657.929 94.7207 641.345 94.2967C635.34 94.0977 629.428 93.3897 623.627 92.2247C629.843 91.3657 648.097 88.4527 652.594 83.6907C654.72 81.4307 657.024 79.3387 659.459 77.4157C666.294 72.0147 672.22 65.3457 679.98 61.1987C683.533 59.3077 687.19 57.4717 690.639 55.3997C686.757 56.2107 682.868 58.3867 679.625 60.6147C672.404 65.5887 664.415 69.7487 658.32 76.1717C656.17 78.4537 654.007 80.7257 651.889 83.0387C648.683 86.5307 638.353 87.9767 633.84 88.6007C627.907 89.4307 621.938 89.8067 615.985 90.4117C610.165 88.8187 604.47 86.7747 598.917 84.3337C583.823 77.7027 570.419 51.8457 569.726 36.1577C593.371 83.7777 607.431 52.7687 627.586 68.6567C631.173 71.4837 635.871 74.2507 640.369 75.2137C636.818 72.2347 632.366 69.7607 628.27 67.6057C592.168 48.5207 593.471 82.9417 568.704 24.7017C567.284 14.1457 564.548 3.71968 560.496 -6.40732C551.21 -29.2183 536.487 -49.2583 519.516 -66.9603L505.13 -62.0063C522.314 -43.9393 538.203 -24.1693 548.534 -1.3233C559.118 22.3937 562.094 48.1797 556.59 73.6157C550.835 97.4127 548.586 122.164 553.538 146.31C561.59 185.466 587.261 213.828 606.184 247.65C613.444 260.643 620.475 273.735 626.497 287.293C614.508 298.593 609.986 315.606 603.996 330.415C603.897 330.659 603.79 330.939 603.714 331.161C600.68 335.477 601.163 343.325 600.585 348.328C600.303 350.92 599.96 353.508 599.46 356.068C598.855 359.219 598.114 364.957 600.491 367.578C600.798 363.854 600.71 359.929 600.708 356.188C600.695 345.548 606.231 339.079 606.995 331.154C608.477 316.292 618.364 302.638 628.501 291.914C630.946 297.69 633.195 303.558 635.188 309.543C646.573 340.767 647.444 374.743 649.556 407.548C649.812 411.504 650.082 415.46 650.383 419.413C652.608 448.457 663.21 480.986 686.797 499.579C676.133 486.49 667.851 472.163 662.502 456.107C657.892 442.201 654.366 422.346 652.485 407.289C649.96 384.357 651.011 360.883 649.092 337.82C651.505 345.812 657.073 350.56 662.174 356.713C663.839 359.472 665.445 362.275 666.726 365.237C669.219 370.898 675.199 373.764 678.453 378.877C679.823 381.029 682.212 383.65 684.645 384.563C683.692 382.162 681.353 379.7 679.398 378.052C674.757 374.13 673.541 367.724 669.277 363.494C666.998 361.253 665.115 358.586 663.723 355.709C659.212 349.317 656.175 343.031 653.238 335.796L647.813 326.024C646.938 315.782 646.649 316.854 644.055 306.848C638.057 283.714 627.971 262.039 613.991 242.658C592.081 212.344 565.877 183.388 559.271 145.222C555.355 121.961 558.851 98.3267 565.339 75.8557C566.432 71.7737 567.325 67.6697 568.022 63.5547Z"
                fill="#765E44"
              />
              <path
                d="M563.948 175.528C566.373 175.203 569.705 175.484 571.456 178.824C574.412 184.46 580.725 185.106 583.232 186.16C585.738 187.215 593.689 186.395 596.379 182.085C599.068 177.775 606.842 169.233 595.209 162.636C583.576 156.039 586.271 152.404 578.507 155.077C570.742 157.751 564.976 158.879 566.045 167.038C566.658 171.715 565.221 173.846 563.712 174.936C563.588 175.026 563.542 175.183 563.599 175.325C563.656 175.466 563.797 175.548 563.948 175.528ZM558.928 190.919L563.951 181.77C564.006 181.67 564.099 181.61 564.211 181.6C564.324 181.591 564.426 181.635 564.496 181.723C565.356 182.802 568.07 185.791 572.788 187.275C578.607 189.107 586.193 188.863 586.037 193.654C585.882 198.445 580.71 204.06 579.776 208.555C578.843 213.051 571.618 215.651 567.246 217.043C562.876 218.435 551.331 217.335 552.553 204.507C553.776 191.678 556.42 196.409 558.928 190.919ZM544.632 188.569C541.399 191.423 536.76 194.926 532.441 196.032C524.76 197.999 516.334 199.771 515.053 213.766C513.772 227.761 518.487 241.83 532.187 232.882C545.888 223.932 547.252 225.269 547.284 214.867C547.31 206.584 549.185 198.665 550.01 190.48C550.535 185.285 550.606 183.294 544.632 188.569ZM546.486 174.267C544.355 172.465 540.478 168.206 539.01 160.221C536.94 148.961 521.324 147.562 518.26 145.228C515.198 142.894 499.313 148.589 495.39 154.91C491.467 161.23 491.28 176.431 500.914 180.794C507.838 183.93 516.6 185.616 524.175 184.881C531.97 184.124 539.514 180.075 546.296 176.257C546.655 176.056 546.872 175.721 546.911 175.312C546.95 174.902 546.8 174.532 546.486 174.267ZM559.396 168.289C557.956 165.444 554.821 160.152 549.915 156.467C542.907 151.199 527.604 148.278 534.208 132.593C540.812 116.906 556.227 118.375 560.942 130.757C565.658 143.14 566.452 141.51 569.66 144.924C572.869 148.337 565.083 153.277 562.756 157.015C560.427 160.754 562.266 164.984 561.677 167.974C561.575 168.492 561.172 168.872 560.649 168.945C560.125 169.017 559.635 168.761 559.396 168.289Z"
                fill="#D6E2ED"
              />
              <path
                d="M554.086 180.293C552.722 180.763 551.235 180.038 550.765 178.673C550.295 177.309 551.021 175.822 552.385 175.352C553.749 174.882 555.236 175.608 555.705 176.972C556.175 178.336 555.45 179.823 554.086 180.293ZM555.409 186.267C554.351 186.631 553.198 186.069 552.833 185.01C552.469 183.952 553.032 182.799 554.09 182.435C555.148 182.07 556.301 182.633 556.665 183.691C557.03 184.749 556.467 185.902 555.409 186.267ZM547.717 182.599C546.659 182.963 545.506 182.401 545.141 181.343C544.777 180.285 545.34 179.132 546.398 178.767C547.456 178.403 548.61 178.965 548.974 180.023C549.338 181.081 548.775 182.235 547.717 182.599ZM547.335 167.729C546.277 168.094 545.123 167.531 544.759 166.472C544.395 165.415 544.957 164.261 546.015 163.897C547.073 163.532 548.227 164.096 548.591 165.153C548.955 166.212 548.393 167.365 547.335 167.729ZM553.298 172.273C551.934 172.743 550.447 172.018 549.978 170.654C549.508 169.29 550.233 167.803 551.597 167.333C552.961 166.863 554.448 167.589 554.918 168.953C555.388 170.317 554.662 171.804 553.298 172.273ZM561.989 181.463C560.625 181.932 559.138 181.207 558.668 179.843C558.198 178.479 558.924 176.992 560.288 176.522C561.652 176.053 563.139 176.778 563.609 178.142C564.079 179.506 563.353 180.993 561.989 181.463Z"
                fill="#A39885"
              />
              <path
                d="M709.364 164.624C709.366 164.624 719.781 165.519 713.13 150.357C706.479 135.195 699.222 133.784 691.165 138.083C683.109 142.383 700.966 145.772 703.226 152.336C705.577 159.165 704.476 159.9 709.364 164.624ZM697.609 155.804C697.647 155.884 697.646 155.969 697.607 156.048C697.567 156.127 697.5 156.179 697.413 156.196C682.64 159.199 676.144 163.466 668.047 147.665C660.923 133.759 669.971 133.5 679.562 137.819C691.023 142.979 696.647 153.802 697.609 155.804ZM697.592 168.768C696.327 170.226 689.261 178.394 684.807 184.089C679.9 190.362 666.878 190.262 658.275 180.809C649.672 171.356 656.603 156.536 670.4 159.444C679.576 161.377 689.85 162.753 697.546 168.36L697.658 168.553C697.668 168.634 697.645 168.707 697.592 168.768ZM703.838 171.163C703.916 173.494 703.893 181.498 700.576 190.5C696.627 201.219 694.726 199.582 687.82 200.05C680.914 200.518 672.508 199.401 681.818 193.713C691.128 188.024 689.772 189.828 690.893 184.667C691.986 179.64 699.489 175.168 703.357 170.984C703.434 170.899 703.55 170.872 703.657 170.912C703.766 170.952 703.835 171.048 703.838 171.163ZM707.657 167.961C707.579 167.87 707.569 167.745 707.629 167.641C707.689 167.537 707.803 167.486 707.921 167.508C712.937 168.459 720.318 168.513 721.951 173.878C723.52 179.034 718.351 183.869 714.899 190.947C710.651 199.658 702.872 200.334 702.78 196.741C702.687 193.149 709.118 183.02 710.055 176.88C710.757 172.28 708.723 169.212 707.657 167.961Z"
                fill="#D6E2ED"
              />
              <path
                d="M700.857 169.244C701.799 168.92 702.299 167.894 701.975 166.952C701.651 166.01 700.625 165.509 699.683 165.834C698.741 166.158 698.241 167.185 698.565 168.127C698.889 169.068 699.915 169.568 700.857 169.244ZM702.179 164.809C703.121 164.485 703.622 163.458 703.297 162.517C702.973 161.575 701.947 161.074 701.005 161.399C700.064 161.723 699.563 162.75 699.887 163.691C700.211 164.633 701.238 165.133 702.179 164.809ZM704.706 169.376C705.271 169.181 705.571 168.565 705.376 168C705.181 167.435 704.566 167.135 704.001 167.329C703.436 167.524 703.136 168.14 703.33 168.704C703.525 169.27 704.141 169.57 704.706 169.376ZM696.924 163.948C697.489 163.753 697.789 163.138 697.595 162.573C697.4 162.008 696.784 161.708 696.22 161.902C695.655 162.097 695.354 162.713 695.549 163.277C695.743 163.843 696.359 164.142 696.924 163.948ZM705.663 165.231C706.228 165.037 706.528 164.421 706.333 163.855C706.139 163.291 705.523 162.991 704.958 163.186C704.393 163.38 704.093 163.995 704.287 164.56C704.482 165.125 705.098 165.426 705.663 165.231ZM701.367 160.511C701.932 160.317 702.233 159.701 702.038 159.136C701.843 158.571 701.228 158.27 700.662 158.465C700.098 158.659 699.798 159.275 699.992 159.84C700.187 160.405 700.802 160.706 701.367 160.511Z"
                fill="#A39885"
              />
              <path
                d="M778.514 74.1786L768.532 83.5236C768.46 83.5916 768.429 83.6836 768.449 83.7806C768.468 83.8766 768.53 83.9516 768.623 83.9856C770.002 84.5096 774.534 86.4106 778.786 90.2016C783.878 94.7426 793.871 98.8356 801.33 88.9246C808.789 79.0126 791.224 61.7906 778.514 74.1786ZM766.405 88.7516C766.433 88.6666 766.493 88.6056 766.577 88.5766C766.661 88.5466 766.746 88.5576 766.82 88.6056C771.172 91.4426 781.851 89.4156 782.562 105.028C783.291 121.012 776.175 117.542 769.342 113.783C762.508 110.024 759.185 103.146 761.329 100.498C763.225 98.1566 765.827 90.4956 766.405 88.7516ZM755.102 85.6736C747.77 85.4316 741.395 85.7726 739.944 95.6606C738.493 105.549 749.62 111.021 756.683 104.393C763.209 98.2696 761.744 88.7936 761.482 87.3856C761.462 87.2746 761.383 87.1926 761.274 87.1656L755.102 85.6736ZM760.22 81.1846C758.49 82.1706 743.975 90.0186 739.548 78.7256C734.839 66.7096 748.241 63.8116 751.139 65.5796C757.613 69.5296 759.147 74.0076 760.356 80.8956C760.376 81.0136 760.324 81.1256 760.22 81.1846ZM764.676 79.7736C762.52 74.8976 756.142 67.1126 757.484 62.1206C758.701 57.5936 764.422 52.7086 768.626 51.8336C774.233 50.6656 781.778 52.3596 778.113 62.4906C775.027 71.0236 771.213 74.3146 765.117 79.8666C765.049 79.9296 764.963 79.9516 764.873 79.9336C764.783 79.9146 764.713 79.8586 764.676 79.7736Z"
                fill="#D6E2ED"
              />
              <path
                d="M764.289 83.731C763.605 83.967 762.858 83.603 762.623 82.919C762.387 82.235 762.751 81.489 763.436 81.253C764.12 81.017 764.866 81.381 765.101 82.065C765.337 82.749 764.973 83.495 764.289 83.731ZM763.056 80.548C762.672 80.68 762.254 80.475 762.122 80.092C761.99 79.708 762.194 79.29 762.578 79.158C762.961 79.026 763.379 79.23 763.511 79.613C763.643 79.997 763.439 80.416 763.056 80.548ZM768.113 81.372C767.729 81.505 767.311 81.3 767.179 80.917C767.046 80.533 767.251 80.115 767.634 79.983C768.018 79.851 768.436 80.054 768.568 80.439C768.7 80.822 768.496 81.24 768.113 81.372ZM769.263 87.487C768.879 87.619 768.46 87.415 768.328 87.031C768.196 86.648 768.4 86.23 768.784 86.097C769.168 85.965 769.586 86.169 769.718 86.553C769.85 86.936 769.646 87.355 769.263 87.487ZM767.013 85.533C766.629 85.665 766.21 85.462 766.078 85.078C765.946 84.694 766.15 84.276 766.534 84.143C766.917 84.011 767.336 84.216 767.468 84.599C767.6 84.983 767.396 85.401 767.013 85.533ZM761.277 85.258C760.894 85.39 760.476 85.186 760.343 84.802C760.211 84.418 760.415 84.001 760.799 83.868C761.182 83.736 761.601 83.94 761.733 84.324C761.865 84.707 761.661 85.126 761.277 85.258ZM764.799 88.822C764.114 89.057 763.369 88.693 763.133 88.009C762.897 87.325 763.261 86.579 763.945 86.344C764.63 86.108 765.376 86.471 765.612 87.156C765.847 87.84 765.483 88.586 764.799 88.822Z"
                fill="#A39885"
              />
              <path
                d="M649.998 277.963L645.609 280.489C645.515 280.544 645.463 280.64 645.47 280.748C645.539 281.833 646.115 287.724 650.66 290.133C655.676 292.793 660.404 289.352 660.152 283.908C659.898 278.465 655.566 275.855 649.998 277.963ZM646.269 287.353C650.344 292.816 648.637 296.17 646.181 301.498C643.724 306.827 635.816 308.786 635.132 305.97C634.448 303.154 630.237 295.353 633.883 292.095C637.061 289.256 641.013 283.613 641.976 282.211C642.028 282.135 642.108 282.092 642.199 282.091C642.292 282.089 642.373 282.128 642.428 282.203L646.269 287.353ZM639.307 280.089L639.277 279.874L639.1 279.746C634.66 278.733 626.635 275.339 622.703 278.041C619.193 280.454 616.512 286.424 619.982 290.778C624.515 296.465 633.318 292.671 635.924 288.054C638.103 284.196 639.054 281.026 639.307 280.089ZM640.116 276.441C638.072 276.111 626.741 273.949 625.761 266.567C624.682 258.451 629.361 255.696 633.295 258.537C637.23 261.378 639.508 261.071 641.175 262.309C642.316 263.157 641.804 264.664 641.25 266.521C640.312 269.663 640.503 272.919 640.438 276.172C640.436 276.256 640.402 276.327 640.338 276.38L640.116 276.441ZM643.036 276.349C642.962 276.301 642.919 276.227 642.913 276.138C642.906 276.05 642.938 275.971 643.003 275.912C645.086 274.024 643.469 271.35 648.62 262.606C653.977 253.514 659.227 253.804 660.871 258.579C662.515 263.353 660.63 265.91 655.759 272.26C653.037 275.808 646.995 278.992 643.036 276.349Z"
                fill="#D6E2ED"
              />
              <path
                d="M642.198 281.015C641.868 281.129 641.508 280.953 641.394 280.622C641.281 280.292 641.456 279.932 641.786 279.819C642.117 279.705 642.477 279.88 642.59 280.211C642.704 280.541 642.529 280.901 642.198 281.015ZM639.854 278.973C639.605 279.059 639.335 278.927 639.25 278.679C639.164 278.431 639.296 278.161 639.545 278.076C639.792 277.99 640.062 278.122 640.148 278.37C640.233 278.618 640.101 278.888 639.854 278.973ZM644.983 279.505C644.736 279.59 644.465 279.458 644.38 279.21C644.295 278.963 644.427 278.692 644.674 278.607C644.922 278.522 645.193 278.653 645.278 278.901C645.363 279.149 645.231 279.419 644.983 279.505ZM642.521 277.768C642.273 277.853 642.004 277.721 641.918 277.473C641.833 277.225 641.964 276.955 642.212 276.87C642.461 276.784 642.73 276.916 642.815 277.164C642.901 277.412 642.77 277.682 642.521 277.768ZM640.473 280.842C640.225 280.928 639.955 280.796 639.87 280.548C639.785 280.3 639.916 280.03 640.164 279.945C640.412 279.859 640.682 279.991 640.767 280.239C640.852 280.487 640.721 280.757 640.473 280.842ZM643.679 281.199C643.431 281.284 643.161 281.152 643.076 280.905C642.99 280.656 643.122 280.386 643.37 280.301C643.618 280.216 643.888 280.347 643.974 280.595C644.059 280.843 643.927 281.113 643.679 281.199ZM643.554 279.398C643.223 279.512 642.864 279.336 642.75 279.006C642.636 278.675 642.811 278.316 643.142 278.202C643.472 278.088 643.833 278.263 643.946 278.594C644.06 278.924 643.884 279.285 643.554 279.398ZM641.45 279.118C641.12 279.231 640.759 279.056 640.645 278.725C640.532 278.395 640.708 278.035 641.038 277.921C641.368 277.807 641.728 277.983 641.842 278.313C641.956 278.644 641.78 279.004 641.45 279.118Z"
                fill="#A39885"
              />
              <path
                d="M584.928 106.664C583.818 109.207 579.72 117.748 573.764 120.181C566.738 123.052 554.558 120.462 557.353 113.169C559.666 107.131 563.384 104.717 568.979 103.583C574.23 102.515 579.346 104.489 584.484 105.765C584.679 105.813 584.826 105.933 584.915 106.112C585.003 106.291 585.007 106.481 584.928 106.664ZM593.198 108.278C593.043 108.137 592.851 108.08 592.644 108.116C592.438 108.151 592.275 108.268 592.176 108.453C587.488 117.215 575.192 130.115 586.958 139.317C593.454 144.399 602.667 135.647 604.353 128.873C606.327 120.936 595.917 110.77 593.198 108.278ZM594.735 104.897C594.528 104.755 594.425 104.526 594.456 104.277C594.487 104.029 594.642 103.832 594.877 103.743C600.202 101.74 603.943 101.236 610.524 102.704C621.283 105.104 622.721 116.819 616.871 119.172C611.021 121.526 607.426 123.215 603.599 115.377C600.758 109.558 596.659 106.227 594.735 104.897ZM593.563 100.304C595.845 100.386 604.177 100.094 607.338 91.8174C610.646 83.1634 598.576 76.9794 593.488 83.9184C590.645 87.7964 592.5 94.9564 592.933 99.7074C592.963 100.039 593.231 100.292 593.563 100.304ZM588.913 102.156C589.1 102.115 589.244 102.009 589.34 101.845C589.436 101.68 589.456 101.502 589.399 101.319C587.88 96.4194 586.021 85.2574 580.387 84.8844C575.267 84.5454 568.991 91.1934 571.615 97.5614C574.589 104.777 585.956 102.804 588.913 102.156Z"
                fill="#D6E2ED"
              />
              <path
                d="M589.799 106.619C589.256 106.806 588.664 106.517 588.477 105.974C588.29 105.431 588.578 104.838 589.121 104.651C589.664 104.464 590.257 104.754 590.444 105.297C590.631 105.84 590.342 106.432 589.799 106.619ZM592.835 106.41C592.562 106.504 592.264 106.359 592.17 106.085C592.076 105.812 592.221 105.514 592.494 105.42C592.767 105.326 593.065 105.472 593.159 105.745C593.253 106.018 593.108 106.316 592.835 106.41ZM587.838 108.582C587.565 108.676 587.268 108.531 587.174 108.258C587.08 107.985 587.225 107.687 587.498 107.593C587.771 107.499 588.068 107.645 588.162 107.918C588.256 108.19 588.111 108.488 587.838 108.582ZM586.78 105.509C586.307 105.672 585.79 105.421 585.627 104.947C585.464 104.473 585.716 103.956 586.189 103.793C586.663 103.63 587.179 103.883 587.342 104.356C587.506 104.83 587.253 105.346 586.78 105.509ZM592.272 104.411C591.602 104.642 590.872 104.286 590.641 103.615C590.41 102.946 590.767 102.215 591.437 101.985C592.106 101.754 592.836 102.11 593.067 102.78C593.298 103.45 592.942 104.18 592.272 104.411Z"
                fill="#A39885"
              />
              <path
                d="M742.104 176.737C743.869 176.98 749.867 178.023 752.411 181.281C755.413 185.125 755.937 193.108 750.94 192.653C746.802 192.276 744.661 190.399 742.984 187.138C741.406 184.076 741.734 180.569 741.625 177.169C741.623 177.04 741.67 176.927 741.765 176.841C741.861 176.756 741.978 176.72 742.104 176.737ZM741.659 171.341C741.597 171.462 741.597 171.59 741.655 171.712C741.712 171.833 741.813 171.914 741.945 171.942C748.181 173.313 758.305 178.664 761.942 169.782C763.95 164.877 756.93 160.707 752.447 160.849C747.194 161.013 742.724 169.224 741.659 171.341ZM739.3 170.982C739.248 171.134 739.123 171.237 738.965 171.262C738.805 171.286 738.657 171.224 738.56 171.094C736.393 168.152 735.429 165.926 735.188 161.601C734.793 154.528 741.786 151.593 744.263 154.8C746.74 158.009 748.411 159.935 744.233 163.67C741.131 166.443 739.786 169.559 739.3 170.982ZM736.663 172.507C736.316 171.082 734.681 165.981 729.011 165.47C723.082 164.936 721.365 173.479 726.545 175.414C729.438 176.495 733.542 174.098 736.405 173.001C736.604 172.925 736.715 172.715 736.663 172.507ZM738.62 175.059C738.563 174.951 738.472 174.88 738.354 174.85C738.235 174.82 738.122 174.839 738.02 174.905C735.253 176.701 728.676 179.798 729.429 183.346C730.113 186.571 735.32 189.292 738.799 186.558C742.743 183.46 739.538 176.774 738.62 175.059Z"
                fill="#D6E2ED"
              />
              <path
                d="M741.226 173.734C741.436 174.037 741.361 174.454 741.058 174.664C740.755 174.875 740.339 174.799 740.128 174.496C739.918 174.193 739.993 173.776 740.296 173.566C740.598 173.356 741.016 173.431 741.226 173.734ZM740.567 171.893C740.673 172.045 740.634 172.255 740.482 172.36C740.33 172.466 740.12 172.429 740.015 172.276C739.909 172.124 739.946 171.914 740.098 171.808C740.251 171.702 740.461 171.74 740.567 171.893ZM742.783 174.603C742.888 174.756 742.849 174.965 742.697 175.07C742.545 175.176 742.335 175.14 742.229 174.987C742.123 174.835 742.162 174.624 742.315 174.519C742.467 174.413 742.677 174.451 742.783 174.603ZM741.067 175.793C741.25 176.057 741.185 176.422 740.921 176.605C740.656 176.789 740.292 176.723 740.108 176.458C739.925 176.195 739.991 175.832 740.256 175.648C740.52 175.464 740.884 175.529 741.067 175.793ZM739.429 172.59C739.17 172.216 738.656 172.123 738.282 172.382C737.907 172.642 737.814 173.156 738.075 173.53C738.334 173.903 738.847 173.997 739.222 173.738C739.596 173.477 739.688 172.964 739.429 172.59Z"
                fill="#A39885"
              />
              <path
                d="M661.274 76.8689C661.711 77.0599 662.555 77.5669 663.187 78.8019C664.079 80.5449 666.705 80.0069 667.321 80.2389C667.938 80.4709 670.259 78.7599 670.593 77.5329C670.924 76.3049 670.209 73.8069 668.418 73.5639C667.13 73.3909 665.612 73.5439 664.408 74.0349C663.168 74.5419 662.131 75.5749 661.207 76.5339L661.154 76.7199L661.274 76.8689Z"
                fill="#D6E2ED"
              />
              <path
                d="M661.571 77.2108C662.08 77.4078 663.076 77.7178 664.061 77.5918C665.469 77.4118 667.474 75.8818 668.722 78.7908C669.97 81.7008 668.134 83.4398 666.085 82.3878C664.035 81.3348 664.153 81.6508 663.384 81.5998C662.614 81.5498 662.834 79.9158 662.616 79.1288C662.4 78.3398 661.675 78.0088 661.365 77.5388C661.312 77.4568 661.308 77.3558 661.355 77.2818L661.571 77.2108Z"
                fill="#D6E2ED"
              />
              <path
                d="M661.913 81.4355C662.624 81.0115 663.73 80.1075 663.015 78.8745C662.625 78.2015 662.227 77.2675 662.996 75.8475C663.247 75.3845 663.324 74.7025 662.7 73.7835L662.521 73.7205L662.402 73.8225C662.453 74.2945 662.344 74.7495 662.105 75.1605C661.318 76.5025 660.241 76.9805 660.319 77.3465C660.438 77.9175 662.074 78.1125 662.052 80.0895C662.047 80.4765 661.921 80.8895 661.66 81.3195L661.718 81.4415L661.913 81.4355Z"
                fill="#B2CEDE"
              />
              <path
                d="M595.848 61.0093C596.549 60.4433 598.138 59.4733 600.761 59.4963C604.459 59.5263 605.856 54.6593 606.784 53.8303C607.712 53.0003 606.874 47.6143 605.109 45.9843C603.344 44.3533 598.534 43.3643 596.562 46.1553C595.143 48.1603 594.073 50.8363 593.844 53.2843C593.608 55.8033 594.431 58.4433 595.228 60.8273C595.271 60.9533 595.364 61.0433 595.491 61.0803C595.618 61.1183 595.744 61.0923 595.848 61.0093Z"
                fill="#D6E2ED"
              />
              <path
                d="M595.492 61.4086C596.584 60.7846 598.747 59.7076 601.039 59.4436C604.318 59.0666 609.436 60.8996 611.251 54.8606C613.066 48.8226 608.26 46.5206 603.956 49.5096C599.653 52.5016 599.81 51.8556 598.072 52.3386C596.334 52.8206 597.411 55.7426 597.197 57.3176C596.983 58.8906 595.446 59.8716 594.907 60.9036C594.813 61.0826 594.841 61.2716 594.973 61.3866C595.108 61.5036 595.31 61.5126 595.492 61.4086Z"
                fill="#D6E2ED"
              />
              <path
                d="M603.316 63.6996C603.227 62.1376 602.68 59.4946 599.988 59.6136C598.521 59.6786 596.607 59.5286 594.902 56.9966C594.348 56.1716 593.271 55.4476 591.186 55.6876C591.082 55.6976 590.973 55.8016 590.924 55.9336C590.876 56.0656 590.904 56.1856 590.992 56.2206C591.825 56.5486 592.493 57.1286 592.971 57.8906C594.532 60.3806 594.39 62.6036 595.069 62.7946C596.132 63.0926 597.89 60.5236 601.18 62.2906C601.825 62.6366 602.406 63.2096 602.898 64.0226C602.948 64.1056 603.053 64.1096 603.155 64.0306C603.257 63.9526 603.322 63.8176 603.316 63.6996Z"
                fill="#B2CEDE"
              />
              <path
                d="M621.536 130.485C621.11 130.703 620.185 131.035 618.829 130.743C616.915 130.332 615.669 132.705 615.099 133.036C614.53 133.366 614.386 136.247 615.126 137.281C615.867 138.315 618.254 139.342 619.575 138.108C620.524 137.221 621.365 135.948 621.748 134.704C622.139 133.424 621.995 131.967 621.838 130.645L621.728 130.487L621.536 130.485Z"
                fill="#D6E2ED"
              />
              <path
                d="M621.082 130.499C620.608 130.769 619.739 131.344 619.212 132.187C618.461 133.391 618.378 135.912 615.334 135.038C612.291 134.162 612.107 131.641 614.218 130.719C616.33 129.799 616.011 129.69 616.537 129.127C617.062 128.562 618.188 129.765 618.935 130.096C619.684 130.427 620.398 130.075 620.959 130.133C621.056 130.143 621.136 130.204 621.164 130.288C621.194 130.372 621.161 130.456 621.082 130.499Z"
                fill="#D6E2ED"
              />
              <path
                d="M617.595 128.09C617.473 128.909 617.473 130.338 618.881 130.563C619.65 130.688 620.625 130.971 621.236 132.465C621.436 132.952 621.916 133.442 623.023 133.542L623.185 133.443L623.18 133.287C622.784 133.027 622.5 132.655 622.334 132.209C621.792 130.75 622.103 129.614 621.771 129.443C621.253 129.173 620.066 130.318 618.55 129.05C618.253 128.801 618.013 128.442 617.845 127.967L617.713 127.936L617.595 128.09Z"
                fill="#B2CEDE"
              />
              <path
                d="M725.526 56.717C726.139 56.056 727.572 54.869 730.17 54.514C733.835 54.013 734.518 48.994 735.317 48.041C736.116 47.087 734.513 41.877 732.533 40.517C730.552 39.156 725.649 38.869 724.099 41.914C722.983 44.102 722.309 46.904 722.433 49.36C722.561 51.887 723.755 54.381 724.887 56.626C724.947 56.744 725.052 56.82 725.182 56.838C725.314 56.858 725.435 56.815 725.526 56.717Z"
                fill="#D6E2ED"
              />
              <path
                d="M725.232 57.1631C726.223 56.3891 728.209 55.0131 730.44 54.4211C733.629 53.5771 738.958 54.6551 739.887 48.4191C740.815 42.1831 735.728 40.5941 731.899 44.1721C728.07 47.7511 728.132 47.0891 726.481 47.8161C724.83 48.5441 726.317 51.2801 726.332 52.8681C726.346 54.4571 724.966 55.6491 724.58 56.7471C724.513 56.9381 724.568 57.1211 724.715 57.2161C724.866 57.3131 725.067 57.2911 725.232 57.1631Z"
                fill="#D6E2ED"
              />
              <path
                d="M733.303 58.3063C732.99 56.7723 732.069 54.2363 729.424 54.7413C727.98 55.0163 726.064 55.1433 724.014 52.8823C723.346 52.1443 722.177 51.5833 720.148 52.1203C720.047 52.1453 719.953 52.2643 719.925 52.4013C719.895 52.5393 719.941 52.6543 720.032 52.6753C720.905 52.8803 721.648 53.3583 722.231 54.0433C724.134 56.2843 724.312 58.5043 725.012 58.5953C726.106 58.7363 727.477 55.9433 730.986 57.2183C731.675 57.4683 732.333 57.9513 732.935 58.6863C732.997 58.7613 733.101 58.7503 733.192 58.6573C733.281 58.5653 733.326 58.4223 733.303 58.3063Z"
                fill="#B2CEDE"
              />
              <path
                d="M842.103 67.6615C842.301 68.2855 842.538 69.6145 841.834 71.3805C840.841 73.8745 843.766 76.1005 844.082 76.9445C844.4 77.7905 848.261 78.6435 849.829 77.8775C851.396 77.1125 853.329 74.1195 851.962 72.0505C850.979 70.5655 849.45 69.1365 847.856 68.3375C846.212 67.5165 844.211 67.3785 842.388 67.2905C842.291 67.2855 842.208 67.3255 842.148 67.4025C842.09 67.4775 842.073 67.5715 842.103 67.6615Z"
                fill="#B2CEDE"
              />
              <path
                d="M842.019 68.2784C842.275 68.9814 842.855 70.2874 843.874 71.1924C845.33 72.4824 848.72 73.1694 846.844 77.0844C844.966 80.9994 841.515 80.6744 840.751 77.6094C839.987 74.5424 839.769 74.9504 839.126 74.1104C838.483 73.2704 840.366 72.0234 840.983 71.0884C841.601 70.1524 841.29 69.1054 841.495 68.3614C841.532 68.2324 841.632 68.1364 841.752 68.1184C841.872 68.0984 841.977 68.1614 842.019 68.2784Z"
                fill="#B2CEDE"
              />
              <path
                d="M837.967 72.4447C839.047 72.7957 840.979 73.1217 841.605 71.2697C841.948 70.2597 842.553 69.0047 844.713 68.5187C845.417 68.3597 846.19 67.8227 846.577 66.3487C846.596 66.2757 846.555 66.1747 846.479 66.1077C846.401 66.0387 846.313 66.0277 846.266 66.0777C845.826 66.5557 845.257 66.8537 844.617 66.9767C842.522 67.3767 841.056 66.6977 840.749 67.1067C840.268 67.7457 841.542 69.6107 839.483 71.3717C839.079 71.7167 838.538 71.9597 837.859 72.0777C837.79 72.0887 837.759 72.1607 837.786 72.2487C837.811 72.3387 837.886 72.4177 837.967 72.4447Z"
                fill="#B2CEDE"
              />
              <path
                d="M870.641 51.3146C870.668 50.8636 870.846 49.9456 871.741 48.9806C873.003 47.6156 871.668 45.4506 871.673 44.8246C871.679 44.1996 869.395 42.6886 868.192 42.7936C866.989 42.8956 864.994 44.3506 865.365 46.0246C865.629 47.2306 866.262 48.5326 867.093 49.4466C867.949 50.3866 869.208 50.9736 870.364 51.4836L870.546 51.4726L870.641 51.3146Z"
                fill="#D6E2ED"
              />
              <path
                d="M870.67 51.5834C870.807 50.9654 871.139 49.7974 871.817 48.8574C872.785 47.5114 875.198 46.2314 873.568 43.5154C871.939 40.7974 869.459 41.8034 869.113 44.4134C868.768 47.0244 868.583 46.7484 868.173 47.5564C867.764 48.3644 869.214 48.9524 869.726 49.5644C870.24 50.1774 870.084 51.0814 870.285 51.6304C870.319 51.7244 870.398 51.7784 870.486 51.7674C870.575 51.7574 870.647 51.6844 870.67 51.5834Z"
                fill="#B2CEDE"
              />
              <path
                d="M874.167 49.452C873.557 48.956 872.39 48.265 871.523 49.306C871.051 49.873 870.349 50.533 868.83 50.309C868.337 50.236 867.704 50.393 867.088 51.247L867.09 51.427L867.22 51.499C867.624 51.301 868.065 51.249 868.51 51.33C869.964 51.592 870.74 52.396 871.042 52.209C871.511 51.915 871.152 50.393 872.921 49.768C873.268 49.646 873.676 49.623 874.146 49.717L874.234 49.623L874.167 49.452Z"
                fill="#B2CEDE"
              />
              <path
                d="M861.609 104.373C861.814 105.086 862.041 106.608 861.181 108.594C859.969 111.402 863.225 114.03 863.557 115.002C863.891 115.975 868.26 117.068 870.069 116.247C871.877 115.431 874.177 112.083 872.686 109.69C871.616 107.965 869.923 106.291 868.132 105.329C866.293 104.339 864.017 104.117 861.947 103.96C861.836 103.951 861.738 103.991 861.67 104.076C861.599 104.16 861.579 104.265 861.609 104.373Z"
                fill="#B2CEDE"
              />
              <path
                d="M861.418 103.973C861.544 105.006 861.667 106.998 861.13 108.827C860.366 111.443 857.323 114.749 861.338 118.069C865.351 121.394 868.645 118.476 867.755 114.239C866.861 110.002 867.299 110.33 867.492 108.852C867.685 107.374 865.115 107.254 863.985 106.586C862.853 105.918 862.602 104.43 861.99 103.689C861.885 103.563 861.732 103.522 861.602 103.586C861.47 103.65 861.397 103.803 861.418 103.973Z"
                fill="#B2CEDE"
              />
              <path
                d="M857.16 109.19C858.377 109.625 860.567 110.058 861.341 107.97C861.76 106.831 862.49 105.426 864.967 104.94C865.773 104.784 866.669 104.196 867.157 102.534C867.182 102.452 867.14 102.335 867.054 102.255C866.969 102.177 866.867 102.158 866.814 102.214C866.297 102.743 865.641 103.064 864.905 103.184C862.508 103.572 860.865 102.751 860.499 103.205C859.932 103.917 861.323 106.082 858.92 108.018C858.448 108.397 857.828 108.655 857.048 108.768C856.968 108.78 856.934 108.857 856.962 108.961C856.987 109.067 857.068 109.158 857.16 109.19Z"
                fill="#B2CEDE"
              />
              <path
                d="M779.696 213.601C779.894 214.225 780.132 215.553 779.428 217.32C778.434 219.814 781.359 222.039 781.675 222.884C781.993 223.729 785.854 224.582 787.423 223.817C788.989 223.051 790.922 220.059 789.555 217.99C788.572 216.504 787.043 215.076 785.449 214.277C783.806 213.456 781.805 213.318 779.981 213.23C779.884 213.224 779.801 213.264 779.742 213.342C779.683 213.417 779.667 213.51 779.696 213.601Z"
                fill="#B2CEDE"
              />
              <path
                d="M779.612 214.218C779.868 214.921 780.448 216.228 781.467 217.132C782.923 218.422 786.313 219.109 784.437 223.024C782.559 226.939 779.108 226.614 778.344 223.549C777.579 220.483 777.362 220.89 776.719 220.05C776.076 219.21 777.959 217.963 778.576 217.029C779.194 216.092 778.882 215.046 779.088 214.301C779.125 214.172 779.225 214.077 779.345 214.059C779.465 214.038 779.57 214.101 779.612 214.218Z"
                fill="#D6E2ED"
              />
              <path
                d="M775.56 218.385C776.641 218.735 778.573 219.062 779.198 217.209C779.541 216.199 780.146 214.944 782.306 214.458C783.01 214.3 783.783 213.763 784.17 212.289C784.19 212.216 784.149 212.115 784.071 212.047C783.994 211.979 783.907 211.968 783.859 212.018C783.419 212.495 782.85 212.794 782.21 212.917C780.115 213.317 778.649 212.637 778.342 213.047C777.861 213.685 779.136 215.551 777.076 217.312C776.672 217.657 776.132 217.899 775.452 218.018C775.383 218.029 775.352 218.1 775.379 218.189C775.405 218.279 775.479 218.358 775.56 218.385Z"
                fill="#B2CEDE"
              />
              <path
                d="M610.849 318.431C611.149 318.771 611.853 319.385 613.154 319.596C614.988 319.893 615.269 322.422 615.658 322.911C616.048 323.4 615.179 325.997 614.167 326.655C613.154 327.314 610.688 327.397 609.947 325.848C609.415 324.736 609.111 323.32 609.204 322.088C609.3 320.821 609.93 319.583 610.527 318.469L610.678 318.366L610.849 318.431Z"
                fill="#B2CEDE"
              />
              <path
                d="M610.706 318.204C611.194 318.605 612.175 319.321 613.288 319.646C614.879 320.109 617.569 319.634 617.958 322.777C618.347 325.922 615.772 326.656 613.893 324.811C612.014 322.967 612.038 323.3 611.218 322.914C610.398 322.528 611.179 321.172 611.205 320.374C611.232 319.576 610.554 318.961 610.375 318.405C610.343 318.308 610.372 318.217 610.448 318.17C610.524 318.124 610.626 318.137 610.706 318.204Z"
                fill="#D6E2ED"
              />
              <path
                d="M614.774 317.73C614.598 318.496 614.104 319.759 612.781 319.472C612.06 319.316 611.099 319.229 610.041 320.339C609.697 320.701 609.102 320.968 608.09 320.674L607.982 320.529L608.039 320.393C608.479 320.301 608.859 320.07 609.16 319.733C610.144 318.631 610.261 317.519 610.614 317.482C611.166 317.424 611.819 318.845 613.597 318.247C613.946 318.131 614.283 317.896 614.595 317.535L614.723 317.552L614.774 317.73Z"
                fill="#B2CEDE"
              />
              <path
                d="M816.307 229.924C816.746 229.815 817.675 229.713 818.863 230.281C820.541 231.082 822.212 229.163 822.811 228.982C823.409 228.802 824.174 226.172 823.716 225.055C823.261 223.937 821.28 222.463 819.791 223.314C818.719 223.925 817.663 224.916 817.037 225.982C816.394 227.078 816.207 228.454 816.063 229.709L816.129 229.881L816.307 229.924Z"
                fill="#B2CEDE"
              />
              <path
                d="M816.059 230.03C816.69 229.978 817.904 229.947 819.003 230.316C820.575 230.841 822.514 232.764 824.624 230.401C826.736 228.038 825.038 225.97 822.444 226.414C819.848 226.861 820.057 226.601 819.164 226.451C818.27 226.299 818.139 227.859 817.707 228.53C817.275 229.202 816.365 229.321 815.9 229.676C815.821 229.737 815.792 229.828 815.829 229.91C815.864 229.991 815.956 230.038 816.059 230.03Z"
                fill="#B2CEDE"
              />
              <path
                d="M819.133 232.737C819.425 232.007 819.739 230.687 818.488 230.168C817.806 229.887 816.967 229.413 816.73 227.896C816.653 227.403 816.317 226.845 815.317 226.51L815.145 226.567L815.115 226.711C815.425 227.038 815.605 227.444 815.661 227.893C815.842 229.359 815.305 230.34 815.573 230.571C815.993 230.932 817.34 230.138 818.462 231.641C818.681 231.937 818.825 232.319 818.874 232.796L818.99 232.853L819.133 232.737Z"
                fill="#B2CEDE"
              />
              <path
                d="M657.03 342.856C657.867 343.279 659.467 344.375 660.567 346.867C662.119 350.388 667.335 349.63 668.518 350.157C669.702 350.682 674.453 347.585 675.245 345.213C676.037 342.84 674.916 337.856 671.429 337.18C668.917 336.691 665.92 336.822 663.499 337.648C661.012 338.503 658.858 340.416 656.937 342.192C656.835 342.287 656.792 342.408 656.814 342.548C656.83 342.684 656.906 342.796 657.03 342.856Z"
                fill="#D6E2ED"
              />
              <path
                d="M657.577 343.563C658.554 344.004 660.473 344.725 662.422 344.589C665.206 344.396 669.315 341.62 671.435 347.471C673.551 353.326 669.752 356.53 665.85 354.234C661.945 351.935 662.143 352.566 660.637 352.381C659.132 352.197 659.748 349.015 659.409 347.443C659.075 345.871 657.689 345.138 657.135 344.182C657.04 344.014 657.043 343.815 657.142 343.674C657.245 343.532 657.414 343.488 657.577 343.563Z"
                fill="#D6E2ED"
              />
              <path
                d="M657.77 351.892C659.213 351.141 661.488 349.491 660.22 346.99C659.533 345.625 658.858 343.745 660.529 341.047C661.075 340.169 661.298 338.837 660.179 336.962C660.125 336.868 659.981 336.808 659.834 336.818C659.688 336.831 659.586 336.908 659.589 337.006C659.637 337.935 659.374 338.818 658.856 339.597C657.16 342.139 654.991 342.959 655.101 343.686C655.274 344.819 658.461 345.389 658.195 349.262C658.14 350.024 657.845 350.822 657.285 351.636C657.227 351.717 657.267 351.822 657.384 351.881C657.502 351.948 657.659 351.95 657.77 351.892Z"
                fill="#B2CEDE"
              />
              <path
                d="M622.995 199.295L613.913 207.797C613.848 207.858 613.82 207.942 613.838 208.03C613.855 208.118 613.911 208.186 613.995 208.218C615.251 208.694 619.374 210.423 623.242 213.873C627.874 218.004 636.966 221.728 643.753 212.71C650.538 203.693 634.557 188.025 622.995 199.295ZM611.977 212.552C612.003 212.476 612.058 212.42 612.134 212.394C612.211 212.367 612.287 212.376 612.357 212.421C616.315 215.001 626.03 213.156 626.678 227.361C627.341 241.903 620.866 238.746 614.65 235.326C608.434 231.905 605.41 225.648 607.361 223.239C609.084 221.11 611.452 214.14 611.977 212.552ZM601.694 209.753C595.025 209.532 589.225 209.843 587.905 218.839C586.584 227.835 596.707 232.813 603.134 226.783C609.07 221.213 607.738 212.591 607.5 211.31C607.481 211.209 607.409 211.135 607.31 211.111L601.694 209.753ZM606.351 205.67C604.777 206.565 591.571 213.707 587.545 203.433C583.26 192.501 595.454 189.864 598.09 191.473C603.98 195.066 605.375 199.14 606.475 205.406C606.493 205.514 606.446 205.615 606.351 205.67ZM610.405 204.385C608.444 199.949 602.641 192.866 603.862 188.326C604.969 184.207 610.174 179.763 613.999 178.966C619.1 177.904 625.964 179.445 622.63 188.661C619.823 196.425 616.352 199.419 610.806 204.47L610.584 204.531C610.502 204.514 610.438 204.462 610.405 204.385Z"
                fill="#D6E2ED"
              />
              <path
                d="M610.053 207.986C609.431 208.2 608.752 207.869 608.538 207.247C608.323 206.624 608.654 205.946 609.277 205.731C609.899 205.517 610.578 205.848 610.793 206.471C611.007 207.093 610.675 207.772 610.053 207.986ZM608.931 205.09C608.582 205.211 608.202 205.023 608.083 204.676C607.962 204.326 608.147 203.946 608.496 203.826C608.845 203.706 609.226 203.891 609.347 204.241C609.466 204.588 609.281 204.97 608.931 205.09ZM613.533 205.84C613.183 205.96 612.802 205.775 612.682 205.426C612.562 205.077 612.748 204.697 613.098 204.576C613.445 204.456 613.826 204.641 613.946 204.991C614.067 205.34 613.881 205.72 613.533 205.84ZM614.578 211.403C614.228 211.523 613.849 211.338 613.729 210.989C613.609 210.639 613.793 210.259 614.143 210.139C614.493 210.019 614.873 210.204 614.993 210.553C615.113 210.903 614.928 211.283 614.578 211.403ZM612.531 209.625C612.182 209.745 611.801 209.56 611.681 209.212C611.56 208.862 611.747 208.482 612.096 208.361C612.444 208.241 612.825 208.426 612.946 208.776C613.066 209.125 612.879 209.505 612.531 209.625ZM607.313 209.375C606.964 209.495 606.584 209.31 606.463 208.96C606.343 208.611 606.529 208.231 606.878 208.111C607.227 207.991 607.607 208.176 607.727 208.525C607.848 208.874 607.662 209.255 607.313 209.375ZM610.517 212.617C609.894 212.831 609.216 212.501 609.002 211.878C608.787 211.256 609.118 210.576 609.741 210.362C610.363 210.148 611.041 210.479 611.256 211.102C611.47 211.725 611.139 212.403 610.517 212.617Z"
                fill="#A39885"
              />
              <path
                opacity="0.199997"
                d="M396.216 475.287C388.434 478.12 390.069 489.568 389.312 496.31C389.293 496.465 389.344 496.605 389.454 496.723C389.568 496.831 389.72 496.884 389.878 496.859C391.242 496.669 394.567 496.119 397.86 494.92C401.282 493.675 404.671 491.727 405.785 488.751C407.66 483.766 405.665 474.29 399.38 474.666C398.181 474.739 397.133 474.953 396.216 475.287ZM226.09 545.151C222.973 546.286 220.937 549.439 221.618 553.656C222.585 559.693 228.982 562.591 230.173 563.079C230.251 563.111 230.335 563.112 230.41 563.084C230.449 563.07 230.486 563.049 230.517 563.02L235.033 559.059C239.529 553.609 238.258 547.741 232.238 545.379C230.038 544.513 227.885 544.498 226.09 545.151ZM386.187 494.214C386.151 494.227 386.117 494.245 386.085 494.268C385.908 494.399 385.865 494.648 385.996 494.824C386.103 494.969 386.292 495.017 386.454 494.958C386.49 494.945 386.525 494.926 386.557 494.903C386.734 494.772 386.769 494.527 386.645 494.347C386.532 494.205 386.347 494.156 386.187 494.214ZM383.856 495.581C383.794 495.603 383.735 495.635 383.681 495.675C383.373 495.903 383.306 496.335 383.534 496.643C383.722 496.895 384.046 496.986 384.326 496.884C384.387 496.861 384.446 496.83 384.502 496.789C384.809 496.561 384.876 496.129 384.648 495.822C384.461 495.569 384.136 495.479 383.856 495.581ZM386.108 496.156C386.04 496.181 385.974 496.215 385.912 496.259C385.559 496.521 385.483 497.021 385.745 497.375C385.958 497.659 386.333 497.761 386.653 497.645C386.722 497.619 386.789 497.584 386.851 497.537C387.207 497.283 387.282 496.782 387.021 496.429C386.805 496.137 386.432 496.038 386.108 496.156ZM388.379 497.737C388.344 497.749 388.311 497.767 388.28 497.79C388.104 497.921 388.063 498.176 388.194 498.353C388.301 498.497 388.49 498.545 388.652 498.487C388.688 498.473 388.722 498.455 388.755 498.431C388.932 498.3 388.967 498.055 388.836 497.878C388.734 497.73 388.543 497.677 388.379 497.737ZM386.493 498.549C386.409 498.58 386.328 498.623 386.252 498.678C385.814 499.003 385.73 499.615 386.045 500.049C386.312 500.405 386.772 500.531 387.173 500.385C387.258 500.354 387.34 500.311 387.417 500.256C387.847 499.933 387.939 499.318 387.624 498.885C387.357 498.529 386.892 498.404 386.493 498.549ZM389.208 499.672C389.092 499.714 388.997 499.797 388.936 499.911C388.849 500.083 388.859 500.271 388.967 500.431C391.443 503.991 393.578 505.931 398.34 507.853C400.983 508.922 403.416 508.855 405.375 508.142C409.193 506.752 411.207 502.911 409.451 500.261C407.165 496.809 405.717 494.388 401.661 495.864C401.007 496.102 400.283 496.442 399.478 496.896C398.379 497.517 397.298 498 396.269 498.374C393.271 499.466 390.707 499.64 389.378 499.642C389.318 499.643 389.261 499.653 389.208 499.672ZM243.365 554.867C238.399 556.675 232.755 562.143 234.184 567.501C234.211 567.599 234.28 567.674 234.377 567.713C234.458 567.751 234.536 567.752 234.611 567.725C234.628 567.718 234.646 567.71 234.664 567.701C234.864 567.589 235.061 567.5 235.259 567.428C237.952 566.448 240.778 568.759 251.758 566.48C253.49 566.121 255.01 565.693 256.333 565.211C264.371 562.285 265.04 557.41 260.966 554.256C256.24 550.584 252.644 551.727 243.648 554.768C243.554 554.8 243.46 554.833 243.365 554.867ZM467.58 474.258C463.219 475.846 464.082 481.853 465.13 487.772C466.733 496.875 473.185 503.235 476.974 501.855C476.977 501.854 476.981 501.853 476.984 501.852C476.988 501.85 476.992 501.849 476.996 501.847C480.365 500.621 489.949 500.623 492.123 500.645C492.163 500.646 492.202 500.639 492.237 500.626C492.296 500.605 492.348 500.566 492.39 500.515C492.453 500.434 492.474 500.334 492.445 500.229C490.928 494.259 497.287 483.038 480.017 476.264C473.817 473.832 469.936 473.401 467.58 474.258ZM229.233 564.734C229.137 564.769 229.049 564.831 228.981 564.917C228.79 565.169 228.835 565.519 229.079 565.712C229.241 565.834 229.442 565.86 229.616 565.797C229.714 565.761 229.803 565.697 229.872 565.606C230.065 565.361 230.021 565.012 229.776 564.819C229.613 564.695 229.409 564.67 229.233 564.734ZM231.636 563.918C231.54 563.953 231.452 564.014 231.384 564.101C231.194 564.353 231.238 564.702 231.483 564.895C231.644 565.018 231.845 565.043 232.019 564.98C232.117 564.944 232.206 564.881 232.275 564.79C232.468 564.545 232.424 564.195 232.179 564.002C232.016 563.879 231.812 563.854 231.636 563.918ZM231.292 565.503C231.163 565.551 231.045 565.634 230.955 565.752C230.707 566.075 230.762 566.545 231.088 566.801C231.304 566.965 231.579 566.999 231.815 566.913C231.942 566.867 232.057 566.786 232.146 566.673C232.399 566.34 232.337 565.872 232.011 565.617C231.801 565.452 231.528 565.418 231.292 565.503ZM228.955 566.41C228.828 566.456 228.713 566.537 228.624 566.651C228.371 566.984 228.426 567.454 228.759 567.706C228.969 567.871 229.239 567.907 229.472 567.822C229.601 567.775 229.718 567.692 229.807 567.574C230.062 567.248 230.005 566.771 229.682 566.523C229.465 566.359 229.19 566.324 228.955 566.41ZM228.409 568.474C228.313 568.509 228.226 568.57 228.157 568.656C227.964 568.901 228.011 569.258 228.256 569.451C228.416 569.57 228.619 569.593 228.794 569.529C228.891 569.494 228.979 569.433 229.048 569.346C229.241 569.101 229.197 568.751 228.952 568.558C228.789 568.435 228.585 568.41 228.409 568.474ZM230.806 567.977C230.676 568.024 230.557 568.107 230.467 568.223C230.211 568.548 230.274 569.016 230.599 569.271C230.816 569.435 231.091 569.47 231.326 569.384C231.453 569.338 231.569 569.257 231.658 569.144C231.911 568.811 231.848 568.343 231.523 568.088C231.313 567.923 231.041 567.891 230.806 567.977ZM232.645 567.347C232.548 567.382 232.46 567.444 232.392 567.53C232.208 567.78 232.252 568.13 232.497 568.323C232.654 568.447 232.856 568.472 233.03 568.409C233.128 568.373 233.216 568.31 233.282 568.22C233.476 567.975 233.431 567.626 233.187 567.432C233.028 567.307 232.823 567.282 232.645 567.347ZM230.27 569.886C230.174 569.921 230.086 569.983 230.019 570.072C229.832 570.315 229.877 570.664 230.122 570.857C230.28 570.983 230.482 571.008 230.658 570.945C230.754 570.91 230.841 570.848 230.909 570.762C231.102 570.517 231.056 570.16 230.811 569.967C230.65 569.848 230.446 569.822 230.27 569.886ZM343.388 536.878C339.36 538.345 339.167 541.263 337.037 546.366C334.468 552.501 332.695 560.137 337.396 558.426C338.501 558.024 339.964 557.105 341.859 555.528C347.446 550.877 349.091 549.101 350.565 548.565C351.715 548.147 352.761 548.483 355.493 548.796C357.124 548.982 358.887 548.632 360.715 547.967C365.678 546.161 371.113 542.029 375.629 540.022C375.75 539.969 375.824 539.85 375.825 539.717C375.824 539.576 375.742 539.465 375.614 539.412C373.024 538.436 364.018 535.399 352.64 535.686C348.209 535.796 345.346 536.166 343.388 536.878ZM378.525 538.706C378.306 538.785 378.106 538.926 377.953 539.126C377.516 539.684 377.62 540.493 378.177 540.93C378.541 541.209 379.004 541.267 379.402 541.122C379.623 541.041 379.824 540.899 379.979 540.698C380.415 540.14 380.312 539.33 379.754 538.894C379.391 538.618 378.926 538.56 378.525 538.706ZM473.115 504.569C472.356 504.846 471.595 505.181 470.84 505.583C460.684 510.983 462.582 525.579 474.241 527.732C477.706 528.369 480.389 528.197 482.517 527.422C487.557 525.588 489.483 520.374 491.265 514.516L491.948 507.015C491.957 506.878 491.89 506.762 491.774 506.696C490.418 505.929 481.779 501.416 473.115 504.569ZM495.031 497.633C494.883 497.687 494.748 497.782 494.644 497.916C494.343 498.3 494.417 498.846 494.791 499.142C495.037 499.332 495.354 499.371 495.628 499.271C495.778 499.217 495.915 499.121 496.021 498.985C496.314 498.605 496.241 498.058 495.86 497.765C495.618 497.573 495.303 497.534 495.031 497.633ZM383.547 539.216C383.327 539.296 383.127 539.436 382.972 539.633C382.539 540.198 382.64 541 383.204 541.435C383.566 541.717 384.028 541.775 384.429 541.629C384.648 541.549 384.847 541.409 385.001 541.213C385.436 540.648 385.335 539.845 384.776 539.409C384.416 539.126 383.95 539.069 383.547 539.216ZM377.583 542.801C377.218 542.934 376.884 543.168 376.627 543.496C375.904 544.432 376.07 545.776 377.006 546.499C377.611 546.97 378.383 547.065 379.05 546.823C379.417 546.689 379.752 546.453 380.008 546.121C380.734 545.192 380.566 543.841 379.63 543.118C379.025 542.651 378.251 542.558 377.583 542.801ZM492.123 501.914C491.858 502.011 491.616 502.18 491.43 502.418C490.905 503.099 491.028 504.076 491.71 504.601C492.146 504.942 492.71 505.011 493.198 504.833C493.464 504.737 493.707 504.567 493.895 504.329C494.419 503.647 494.297 502.67 493.616 502.145C493.175 501.806 492.609 501.737 492.123 501.914ZM496.365 500.906C496.216 500.96 496.08 501.055 495.975 501.187C495.675 501.57 495.749 502.117 496.13 502.41C496.372 502.606 496.684 502.644 496.956 502.545C497.107 502.49 497.246 502.393 497.353 502.256C497.649 501.882 497.572 501.329 497.198 501.033C496.952 500.843 496.637 500.807 496.365 500.906ZM383.07 543.01C382.703 543.144 382.369 543.378 382.114 543.709C381.391 544.645 381.563 545.987 382.492 546.712C383.096 547.179 383.872 547.275 384.54 547.032C384.906 546.899 385.239 546.665 385.495 546.334C386.224 545.395 386.052 544.054 385.116 543.331C384.516 542.862 383.739 542.766 383.07 543.01ZM501.457 501.263C501.307 501.317 501.17 501.412 501.065 501.544C500.772 501.925 500.838 502.474 501.22 502.767C501.466 502.961 501.78 502.999 502.051 502.901C502.201 502.846 502.338 502.749 502.443 502.613C502.743 502.23 502.672 501.691 502.288 501.39C502.047 501.199 501.73 501.163 501.457 501.263ZM375.94 547.342C375.931 547.346 375.922 547.349 375.913 547.354C374.029 548.12 364.443 552.006 356.645 554.844C355.665 555.2 354.713 555.541 353.809 555.856C353.763 555.872 353.718 555.888 353.672 555.904C344.84 559.12 340.055 573.705 347.353 586.918C351.57 594.564 359.759 597.105 366.332 594.712C371.173 592.951 375.138 588.511 375.99 581.463C377.328 570.417 379.708 558.351 376.353 547.559C376.329 547.468 376.27 547.398 376.18 547.356C376.098 547.319 376.022 547.312 375.94 547.342ZM497.655 504.431C497.389 504.528 497.146 504.699 496.959 504.941C496.425 505.618 496.555 506.592 497.229 507.119C497.67 507.46 498.237 507.531 498.724 507.353C498.989 507.257 499.23 507.087 499.415 506.847C499.939 506.166 499.816 505.189 499.135 504.665C498.701 504.324 498.14 504.255 497.655 504.431ZM387.212 545.843C386.991 545.924 386.789 546.067 386.634 546.268C386.197 546.826 386.3 547.635 386.866 548.07C387.225 548.347 387.691 548.405 388.091 548.259C388.31 548.18 388.509 548.039 388.66 547.84C389.096 547.283 388.993 546.473 388.435 546.036C388.076 545.755 387.613 545.698 387.212 545.843ZM494.477 507.455C494.329 507.509 494.194 507.604 494.09 507.739C493.796 508.12 493.864 508.668 494.244 508.962C494.49 509.152 494.807 509.191 495.08 509.092C495.228 509.038 495.364 508.942 495.467 508.808C495.761 508.427 495.694 507.878 495.312 507.584C495.067 507.395 494.75 507.356 494.477 507.455ZM381.652 549.52C381.432 549.601 381.23 549.743 381.076 549.944C380.639 550.502 380.743 551.311 381.3 551.748C381.664 552.024 382.128 552.079 382.528 551.934C382.747 551.854 382.947 551.714 383.102 551.516C383.539 550.959 383.435 550.149 382.878 549.712C382.514 549.433 382.051 549.375 381.652 549.52ZM500.449 507.259C500.299 507.313 500.163 507.409 500.058 507.544C499.765 507.925 499.832 508.473 500.213 508.767C500.459 508.957 500.776 508.995 501.048 508.896C501.197 508.842 501.333 508.747 501.436 508.612C501.737 508.229 501.663 507.682 501.282 507.389C501.04 507.198 500.723 507.159 500.449 507.259ZM390.134 552.213C390.063 552.239 390.008 552.287 389.971 552.356C380.946 567.804 373.663 573.471 388.322 588.614C393.574 594.039 397.309 595.586 399.813 594.675C403.458 593.348 404.49 586.807 403.784 579.44C402.375 564.59 392.363 554.136 390.485 552.285C390.409 552.213 390.315 552.181 390.211 552.194C390.184 552.198 390.157 552.204 390.134 552.213ZM271.65 602.786C267.681 604.23 268.47 609.693 269.42 615.075C270.883 623.362 276.748 629.149 280.201 627.892C280.203 627.892 280.205 627.891 280.207 627.89C280.211 627.889 280.215 627.887 280.219 627.886C283.286 626.77 291.999 626.772 293.98 626.79C294.018 626.789 294.053 626.783 294.085 626.771C294.136 626.753 294.181 626.719 294.219 626.67C294.276 626.599 294.301 626.507 294.273 626.409C292.888 620.981 298.674 610.767 282.967 604.612C277.325 602.4 273.793 602.007 271.65 602.786ZM305.253 591.27C293.254 595.638 293.992 606.968 296.806 613.623C299.201 619.29 299.568 624.59 299.624 626.181C299.629 626.288 299.679 626.378 299.771 626.427C299.849 626.473 299.93 626.485 300.008 626.456C300.026 626.45 300.045 626.44 300.063 626.429L313.086 619.479C330.174 610.8 318.682 586.852 305.954 591.028C305.715 591.106 305.482 591.187 305.253 591.27ZM296.619 624.048C296.484 624.097 296.361 624.183 296.266 624.305C296.001 624.65 296.059 625.153 296.405 625.418C296.63 625.593 296.917 625.628 297.164 625.538C297.3 625.488 297.423 625.401 297.517 625.279C297.789 624.93 297.726 624.438 297.378 624.166C297.154 623.994 296.867 623.958 296.619 624.048ZM293.981 627.943C293.739 628.031 293.517 628.188 293.347 628.408C292.873 629.021 292.981 629.912 293.604 630.392C294.001 630.699 294.516 630.762 294.959 630.601C295.201 630.513 295.421 630.359 295.59 630.142C296.063 629.521 295.954 628.63 295.334 628.159C294.936 627.847 294.423 627.782 293.981 627.943ZM297.833 627.029C297.698 627.078 297.576 627.163 297.483 627.285C297.211 627.633 297.277 628.133 297.622 628.397C297.847 628.573 298.134 628.608 298.381 628.518C298.517 628.468 298.641 628.381 298.735 628.258C298.999 627.912 298.941 627.411 298.595 627.145C298.371 626.974 298.082 626.938 297.833 627.029ZM302.474 627.348C302.338 627.398 302.214 627.485 302.12 627.608C301.848 627.955 301.914 628.455 302.259 628.72C302.484 628.895 302.768 628.931 303.015 628.842C303.151 628.792 303.275 628.704 303.372 628.581C303.637 628.236 303.578 627.733 303.233 627.469C303.008 627.293 302.721 627.258 302.474 627.348ZM299.012 630.236C298.769 630.325 298.548 630.48 298.377 630.698C297.895 631.314 298.01 632.202 298.626 632.684C299.023 632.992 299.538 633.055 299.981 632.893C300.223 632.806 300.443 632.652 300.612 632.435C301.092 631.811 300.976 630.923 300.363 630.448C299.965 630.137 299.454 630.075 299.012 630.236ZM313.175 625.967C309.737 627.219 306.576 629.006 302.611 631.193C302.528 631.239 302.476 631.325 302.461 631.421C302.447 631.518 302.482 631.613 302.555 631.678C306.791 635.578 312.525 644.806 318.093 645.173C319.697 645.277 321.494 644.931 323.277 644.282C327.112 642.886 330.878 640.088 332.487 637.358C335.627 632.036 336.526 623.734 324.895 623.963C320.079 624.049 316.498 624.758 313.175 625.967ZM296.121 632.985C295.987 633.034 295.864 633.12 295.771 633.241C295.499 633.59 295.565 634.089 295.91 634.354C296.13 634.531 296.416 634.567 296.665 634.477C296.801 634.427 296.926 634.339 297.023 634.214C297.288 633.869 297.222 633.369 296.877 633.105C296.657 632.931 296.368 632.895 296.121 632.985ZM301.559 632.806C301.422 632.856 301.297 632.944 301.2 633.068C300.933 633.406 300.991 633.909 301.339 634.181C301.563 634.352 301.852 634.385 302.102 634.294C302.238 634.245 302.362 634.159 302.459 634.039C302.724 633.694 302.658 633.194 302.31 632.922C302.087 632.752 301.805 632.717 301.559 632.806ZM299.662 635.683C299.626 635.696 299.593 635.715 299.564 635.741C297.956 637.165 284.881 649.269 294.879 657.725C298.799 661.039 302.309 661.41 305.14 660.379C309.997 658.612 312.857 652.714 312.354 650.452C310.567 642.462 306.523 639.34 299.906 635.699C299.829 635.659 299.74 635.654 299.662 635.683ZM255.914 697.258C252.531 698.489 249.043 702.069 240.628 708.651C225.338 720.623 239.336 731.304 255.548 735.215C261.437 736.636 265.874 736.382 269.385 735.104C275.539 732.864 278.845 727.478 282.119 722.462C285.018 718.033 290.729 714.16 295.171 711.621C303.381 706.922 301.115 706.243 295.08 704.842C285.566 702.647 275.959 701.724 266.641 698.585C261.377 696.813 258.681 696.251 255.914 697.258ZM376.898 668.645C370.326 671.038 364.426 676.422 366.687 682.909C372.529 699.641 391.72 690.762 403.359 688.844C403.412 688.835 403.462 688.822 403.511 688.805C403.685 688.741 403.826 688.62 403.914 688.451C404.034 688.232 404.047 687.995 403.947 687.765C402.188 683.754 394.748 668.175 385.072 667.36C382.609 667.151 379.693 667.628 376.898 668.645ZM311.173 693.824C310.643 694.017 310.16 694.357 309.79 694.835C308.738 696.191 308.992 698.142 310.344 699.187C311.215 699.868 312.338 700.004 313.306 699.651C313.836 699.458 314.32 699.119 314.691 698.643C315.742 697.288 315.489 695.337 314.144 694.289C313.268 693.609 312.143 693.472 311.173 693.824ZM302.95 699.61C302.539 699.76 302.164 700.022 301.876 700.391C301.062 701.443 301.255 702.952 302.307 703.766C302.982 704.293 303.852 704.4 304.603 704.126C305.013 703.977 305.388 703.714 305.676 703.345C306.49 702.293 306.298 700.784 305.253 699.968C304.573 699.442 303.702 699.337 302.95 699.61ZM309.467 703.152C308.937 703.345 308.454 703.685 308.084 704.163C307.032 705.518 307.276 707.465 308.631 708.517C309.504 709.192 310.626 709.33 311.594 708.977C312.125 708.784 312.61 708.444 312.982 707.964C314.037 706.616 313.784 704.665 312.431 703.62C311.56 702.938 310.436 702.799 309.467 703.152ZM304.131 709.653C303.72 709.802 303.345 710.066 303.057 710.438C302.244 711.49 302.436 712.999 303.48 713.815C304.159 714.339 305.027 714.446 305.777 714.173C306.189 714.023 306.566 713.758 306.855 713.384C307.671 712.339 307.476 710.823 306.431 710.007C305.753 709.486 304.882 709.379 304.131 709.653ZM318.175 707.103C317.645 707.296 317.161 707.635 316.792 708.114C315.74 709.469 315.983 711.416 317.338 712.468C318.212 713.147 319.33 713.283 320.297 712.931C320.829 712.738 321.316 712.396 321.689 711.914C322.742 710.56 322.491 708.615 321.146 707.568C320.27 706.888 319.144 706.75 318.175 707.103ZM310.113 714.169C309.943 714.231 309.783 714.327 309.638 714.456C302.757 720.616 295.318 727.545 291.489 736.017C287.762 744.243 286.313 754.732 287.187 763.711C288.403 776.203 305.553 781.8 314.152 779.817C314.567 779.721 314.989 779.594 315.42 779.437C323.925 776.342 335.153 761.945 333.778 757.819C332.326 753.487 336.722 735.413 324.869 728.777C316.46 724.069 313.155 718.095 311.947 715.003C311.767 714.554 311.412 714.242 310.93 714.128C310.646 714.06 310.368 714.076 310.113 714.169ZM320.693 715.768C320.281 715.918 319.904 716.184 319.616 716.557C318.8 717.602 318.992 719.111 320.044 719.924C320.719 720.452 321.59 720.561 322.342 720.288C322.751 720.139 323.126 719.875 323.413 719.504C324.226 718.452 324.034 716.943 322.99 716.127C322.311 715.602 321.443 715.496 320.693 715.768ZM406.185 688.688C406.08 688.726 405.983 688.793 405.909 688.888C405.699 689.155 405.742 689.547 406.019 689.761C406.193 689.898 406.417 689.924 406.61 689.854C406.715 689.815 406.812 689.748 406.886 689.653C407.101 689.376 407.05 688.988 406.776 688.78C406.603 688.644 406.378 688.617 406.185 688.688ZM408.618 689.789C408.358 689.884 408.121 690.05 407.938 690.285C407.422 690.946 407.54 691.908 408.209 692.421C408.635 692.753 409.187 692.819 409.663 692.646C409.924 692.551 410.163 692.384 410.345 692.15C410.861 691.489 410.735 690.529 410.074 690.014C409.643 689.682 409.092 689.616 408.618 689.789ZM405.068 691.813C404.856 691.89 404.662 692.027 404.513 692.221C404.093 692.756 404.194 693.533 404.729 693.953C405.08 694.223 405.526 694.278 405.912 694.138C406.121 694.061 406.313 693.927 406.462 693.738C406.879 693.195 406.779 692.417 406.243 691.998C405.895 691.729 405.451 691.674 405.068 691.813ZM401.831 693.471C401.724 693.51 401.627 693.578 401.552 693.671C401.342 693.939 401.395 694.335 401.67 694.543C401.842 694.678 402.063 694.705 402.254 694.636C402.362 694.597 402.459 694.527 402.534 694.428C402.744 694.16 402.694 693.772 402.426 693.562C402.253 693.425 402.026 693.4 401.831 693.471ZM405.083 695.682C404.899 695.749 404.733 695.867 404.605 696.034C404.238 696.508 404.326 697.182 404.79 697.545C405.095 697.781 405.483 697.829 405.819 697.707C406.005 697.639 406.175 697.52 406.306 697.35C406.669 696.886 406.581 696.212 406.114 695.842C405.809 695.609 405.419 695.56 405.083 695.682ZM545.377 424.269C545.553 423.474 545.801 422.329 546.501 421.102C546.844 420.495 547.333 420.01 547.939 419.69C547.341 421.245 546.433 422.788 545.377 424.269ZM577.029 397.537C576.909 397.572 576.786 397.601 576.661 397.621C577.076 397.462 577.347 397.222 577.52 396.943C578.247 396.728 578.973 396.555 579.701 396.432C578.97 396.706 578.272 397.093 577.624 397.345C577.504 397.367 577.385 397.399 577.268 397.442C577.21 397.463 577.152 397.487 577.095 397.513L577.029 397.537ZM352.019 389.375C351.909 388.842 351.79 388.312 351.67 387.775C352.014 388.38 352.068 388.917 352.019 389.375ZM0.136963 432.958C12.003 466.565 44.496 490.919 76.267 504.529C80.595 506.376 84.937 508.194 89.281 509.995C125.334 524.912 163.171 538.889 193.898 563.621C199.422 567.816 204.748 572.225 209.926 576.796C209.429 577.483 208.999 578.221 208.662 578.984C205.846 580.218 202.941 581.398 199.975 582.477C192.119 585.336 183.831 587.497 175.596 588.136C175.779 587.521 174.542 586.268 175.858 584.543C176.123 584.197 176.518 583.912 177.038 583.698L177.066 583.547L176.887 583.421C176.431 583.373 175.813 583.367 175.278 583.562C174.73 583.762 174.27 584.172 174.168 584.967C174.165 584.843 174.159 584.713 174.163 584.587L174.173 584.525C174.205 584.339 174.213 584.153 174.198 583.976C174.432 582.038 175.608 579.45 172.432 577.914C171.289 577.36 170.325 577.293 169.603 577.556C168.606 577.919 168.07 578.911 168.158 580.118C167.85 580.172 167.554 580.246 167.293 580.341C167.032 580.436 166.804 580.552 166.63 580.69C165.498 581.576 164.469 584.318 165.919 585.743C166.971 586.764 168.44 587.65 169.861 588.014C170.403 588.157 170.97 588.208 171.535 588.21L171.452 588.323C167.186 588.381 162.954 587.985 158.833 587.026C149.636 584.857 140.25 588.605 128.301 584.513C124.101 583.085 119.73 581.485 115.423 580.403C117.457 584.074 124.192 585.436 127.965 585.965C131.024 586.38 134.068 586.984 137.09 587.662C142.926 588.928 151.561 592.472 157.566 590.71C157.847 590.708 158.2 590.696 158.518 590.68C174.751 589.764 192.39 590.68 207.982 585.197C208.209 586.094 208.594 586.993 209.157 587.876C211.988 592.293 217.447 592.745 221.603 591.232C222.499 590.906 223.334 590.489 224.07 590C233.836 599.597 243.143 609.669 252.332 619.874C258.04 626.221 263.45 632.752 268.729 639.337C267.939 644.585 271.091 650.208 277.709 651.43C277.947 651.468 278.177 651.509 278.398 651.545C281.829 655.904 285.252 660.241 288.718 664.537C287.816 664.592 286.952 664.591 286.159 664.489C285.104 664.359 284.039 664.526 282.984 664.91C278.626 666.495 274.434 671.797 271.824 675.323C268.592 679.705 265.414 693.092 280.292 696.625C286.907 698.198 289.729 698.127 291.452 697.5C292.249 697.21 292.811 696.801 293.404 696.379C293.997 695.957 294.624 695.522 295.553 695.184C296.194 694.951 296.978 694.764 297.995 694.659L310.191 692.513C310.219 692.509 310.246 692.503 310.271 692.494C310.367 692.459 310.44 692.385 310.484 692.29C310.538 692.163 310.531 692.032 310.459 691.925C309.959 691.144 309.005 689.481 308.295 687.122C313.03 692.095 317.984 696.872 323.242 701.388C323.097 701.881 323.23 702.406 323.601 702.786C326.248 705.494 330.991 711.038 333.252 717.957C336.496 727.851 333.922 746.161 354.072 744.734C356.979 744.53 359.555 743.984 361.798 743.168C368.599 740.692 372.341 735.735 372.999 730.334C390.911 736.816 409.841 740.412 428.893 742.15C459.567 745.692 487.403 758.897 509.996 779.86C526.797 795.594 540.249 814.36 551.835 834.187L567.703 828.411C555.148 806.038 539.735 785.237 520.284 768.364C510.454 759.937 499.792 752.876 488.471 747.243C460.483 722.187 456.043 713.319 457.643 704.728C458.491 705.324 459.51 706.116 460.469 707.288C461.144 708.114 461.541 709.091 461.587 710.154C461.595 710.268 461.713 710.341 461.886 710.337C461.946 710.335 462.005 710.324 462.059 710.304C462.153 710.27 462.231 710.211 462.263 710.141C462.898 708.78 463.014 707.707 462.845 706.855C463.852 707.385 464.896 707.811 465.98 708.073C468.819 708.751 472.227 708.575 475.026 707.747C475.116 707.72 475.206 707.691 475.293 707.659C478.951 706.328 479.619 700.753 478.489 698.203C478.129 697.396 477.32 696.543 476.343 695.778C478.541 692.252 476.89 688.126 470.862 687.91C469.518 687.862 468.417 688.032 467.508 688.363C463.684 689.754 463.236 694.002 462.107 696.93C461.925 697.228 461.763 697.561 461.645 697.92L461.607 698.042C461.482 698.271 461.362 698.489 461.232 698.702C461.771 697.284 461.42 696.182 460.712 695.335C463.129 688.598 465.558 679.614 463.052 663.919C462.198 658.489 461.122 652.542 459.132 647.417C458.494 652.833 459.806 659.177 461.616 664.284C471.752 693.003 431.538 696.94 475.991 741.716C460.099 735.512 438.701 714.064 433.914 695.527C439.428 691.617 438.487 682.181 432.476 679.135C432.44 675.75 432.531 672.369 432.732 668.997C435.69 662.537 438.395 655.978 441.593 649.63C444.022 644.8 449.596 633.748 454.752 631.481C458.154 629.985 461.532 628.424 464.926 626.881C474.469 622.494 482.198 615.103 490.549 608.898C494.293 606.106 498.221 602.566 500.62 598.519C496.973 601.6 493.51 605.004 490.03 608.272C483.764 614.134 476.056 617.953 468.685 622.239C468.577 622.146 468.466 622.07 468.351 622.003C468.835 621.67 469.272 621.294 469.653 620.857C470.659 619.693 471.414 618.047 471.711 616.535C472.125 614.432 469.59 612.671 468.086 612.579C467.732 612.554 467.307 612.643 466.863 612.805C466.323 613.001 465.756 613.305 465.257 613.642C464.133 612.875 463.072 612.727 462.276 613.016C461.288 613.376 460.706 614.411 460.91 615.781C461.305 618.487 460.997 618.234 460.762 619.116C460.647 619.532 461.019 619.846 461.529 620.108C461.08 620.288 460.678 620.576 460.381 620.833C460.323 620.879 460.289 620.967 460.3 621.046L460.417 621.161C461.002 621.031 461.513 621.045 461.949 621.194C464.175 621.92 463.775 623.836 464.368 624.184C464.451 624.24 464.563 624.23 464.706 624.178C464.899 624.107 465.148 623.961 465.463 623.794C465.78 623.627 466.166 623.435 466.623 623.269C466.831 623.193 467.054 623.123 467.29 623.063C466.166 623.738 465.058 624.416 463.963 625.129C460.87 627.128 457.641 628.918 454.281 630.439C447.215 633.667 436.96 653.061 433.618 659.719C434.531 652.757 435.995 645.844 438.073 639.022C443.936 620.231 453.857 603.161 464.668 586.823C465.926 586.405 467.179 585.969 468.426 585.515C476.909 582.428 485.124 578.506 492.854 573.896C499.34 570.008 505.798 565.496 511.108 559.975C511.949 560.732 513.191 561.817 514.226 563.542C514.767 564.458 515.022 565.479 514.918 566.539C514.909 566.65 515.017 566.743 515.19 566.763C515.275 566.772 515.361 566.761 515.432 566.735C515.501 566.71 515.557 566.671 515.587 566.619C516.419 565.37 516.685 564.317 516.636 563.454C517.554 564.125 518.528 564.701 519.564 565.106C522.275 566.187 525.68 566.502 528.567 566.082C528.884 566.037 529.186 565.961 529.471 565.857C532.811 564.641 534.07 559.67 533.364 557.141C533.119 556.283 532.445 555.324 531.586 554.424C534.273 551.261 533.224 546.94 527.297 545.857C525.554 545.541 524.178 545.658 523.063 546.063C519.768 547.263 518.761 550.991 517.34 553.519C517.109 553.794 516.905 554.101 516.731 554.447L516.672 554.56C516.522 554.764 516.37 554.961 516.21 555.16C516.617 554.43 516.742 553.745 516.676 553.13C516.951 552.722 517.217 552.31 517.474 551.9C518.887 549.849 520.357 547.835 521.878 545.853L530.104 534.626C532.953 530.738 538.645 522.401 543.478 520.642C543.588 520.602 543.698 520.565 543.809 520.532C543.813 520.53 543.817 520.529 543.821 520.527C545.559 519.895 551.575 514.305 553.007 512.913C555.981 510.011 560.752 506.049 561.772 501.797C559.036 505.601 555.658 508.941 552.316 512.201C551.277 513.227 544.608 519.51 543.631 519.998C543.385 520.056 543.144 520.129 542.906 520.216C542.035 520.533 541.22 521.024 540.462 521.542C539.136 522.44 537.915 523.466 536.736 524.543C528.083 532.337 522.077 541.219 516.362 551.217C516.281 551.362 516.199 551.5 516.116 551.639C515.492 550.678 514.47 549.945 513.666 549.473C513.561 549.413 513.406 549.399 513.272 549.447C513.258 549.452 513.244 549.458 513.231 549.465C513.09 549.533 513.039 549.643 513.101 549.745C513.697 550.699 513.991 551.622 514.008 552.489C514.102 556.924 510.435 557.395 510.171 558.679C510.148 558.82 510.191 558.962 510.299 559.122C499.778 569.852 482.74 577.069 469.387 581.929C468.737 582.166 468.098 582.396 467.467 582.621C477.396 567.809 487.795 552.783 496.865 537.094C499.674 538.393 502.218 538.357 504.397 537.564C509.734 535.621 512.875 529.141 512.324 526.657C511.348 522.286 509.758 519.242 507.513 516.794C507.937 515.884 508.353 514.968 508.764 514.046C511.909 517.528 515.299 520.631 518.633 520.847C520.395 520.962 522.372 520.582 524.332 519.869C528.547 518.335 532.684 515.261 534.452 512.264C537.905 506.413 538.889 497.29 526.107 497.531C521.504 497.62 517.927 498.224 514.67 499.251C515.797 496 516.835 492.714 517.749 489.382C522.989 484.376 523.559 477.381 521.451 471.568C521.543 470.953 521.625 470.334 521.702 469.724C522.244 465.439 522.548 461.208 522.649 457.009C527.675 448.907 532.281 440.127 539.041 433.388C542.925 429.54 548.307 423.693 549.694 417.962C551.7 409.663 548.559 411.281 556.018 408.084C561.711 405.646 567.525 401.303 573.245 398.599C573.29 399.064 573.31 399.622 573.214 400.247C573.139 400.772 572.915 401.253 572.528 401.626L572.567 401.803L572.767 401.871C572.841 401.849 572.911 401.825 572.98 401.8C573.573 401.584 573.948 401.291 574.18 400.984C574.32 401.531 574.522 402.063 574.793 402.555C575.5 403.835 576.72 405.044 577.972 405.809C578.691 406.244 579.522 406.211 580.291 405.931C581.383 405.534 582.346 404.637 582.682 403.871C582.864 403.456 582.907 402.867 582.863 402.243C583.055 402.208 583.238 402.158 583.41 402.096C585.076 401.489 585.708 399.645 583.93 397.551C583.299 396.8 582.664 396.4 582.041 396.22C582.463 396.216 582.876 396.231 583.29 396.272C587.181 396.636 589.686 395.999 591.996 395.158C592.52 394.967 593.034 394.766 593.552 394.564C594.086 394.355 594.623 394.145 595.18 393.942C596.538 393.448 598.006 393.004 599.815 392.758C602.625 392.375 605.571 391.909 608.318 391.241C605.694 390.352 602.183 391.115 599.626 391.963C594.856 393.558 589.859 394.005 584.853 394.108C583.034 394.13 580.566 394.746 577.752 395.687C577.716 395.293 577.602 394.911 577.49 394.603L577.323 394.464L577.182 394.532C577.111 395.09 576.926 395.539 576.66 395.885C576.579 395.981 576.503 396.067 576.426 396.153C576.234 396.221 576.041 396.29 575.847 396.361C575.315 396.554 574.774 396.759 574.23 396.969C573.85 396.957 573.533 396.917 573.322 396.993C573.276 397.01 573.236 397.032 573.2 397.061C573.116 397.125 573.095 397.249 573.096 397.415C565.883 400.29 557.7 404.285 552.603 406.14C552.446 406.197 552.291 406.252 552.139 406.305C554.286 399.193 556.355 392.002 559.13 385.109C559.899 383.409 570.572 371.648 569.823 367.193C569.105 369.806 565.873 374.305 564.29 376.576C563.462 377.767 559.057 383.998 558.604 384.852C555.193 392.416 550.934 399.616 549.556 407.927C549.13 410.591 548.793 413.272 548.738 415.976C548.714 417.048 548.486 418.136 548.111 419.228L547.956 419.144C547.245 419.086 546.675 419.161 546.214 419.312C546.306 418.515 546.317 417.721 546.206 416.939C545.92 414.85 544.902 412.579 543.604 410.907C542.345 409.274 539.952 409.292 538.132 409.955C537.355 410.237 536.683 410.637 536.247 411.076C535.487 411.843 534.983 413.472 534.787 414.964C534.55 415.025 534.324 415.095 534.112 415.173C530.694 416.417 530.358 419.629 533.075 421.378C536.226 423.413 535.685 423.502 536.387 424.542C536.699 425.01 537.296 424.936 537.981 424.686C538.021 424.672 538.061 424.657 538.102 424.641C537.881 425.269 537.821 425.948 537.816 426.481C537.811 426.583 537.871 426.702 537.966 426.759C538.025 426.802 538.083 426.814 538.127 426.798C538.151 426.789 538.172 426.771 538.186 426.745C538.579 426.021 539.059 425.514 539.598 425.193C539.886 425.022 540.163 424.892 540.425 424.796C542.387 424.082 543.678 425.249 544.511 425.407C542.425 428.052 539.932 430.422 537.909 432.147C531.793 437.372 526.976 444.201 522.678 451.133C522.336 429.033 517.007 407.885 512.874 386.144C513.047 385.615 513.271 385.044 513.581 384.457C513.997 383.683 514.613 383.068 515.397 382.691C515.482 382.652 515.504 382.528 515.444 382.408C515.388 382.279 515.272 382.188 515.171 382.184C514.361 382.146 513.712 382.246 513.195 382.435C512.924 382.533 512.689 382.656 512.486 382.795C512.569 381.86 512.56 380.924 512.405 380.017C512.187 378.709 511.717 377.351 511.08 376.079C510.609 373.21 510.175 370.327 509.784 367.429C505.905 334.72 526.679 310.035 525.008 279.946C521.817 300.922 511.808 320.126 508.854 341.09C507.645 349.888 507.271 358.764 508.05 367.619C508.234 369.289 508.428 370.963 508.619 372.63C507.143 371.501 504.96 371.607 503.204 372.246C502.238 372.598 501.4 373.111 500.88 373.669C500.376 374.201 499.986 375.091 499.717 376.086C498.84 375.943 498.016 376.01 497.306 376.269C495.27 377.009 494.179 379.322 495.496 382.773C497.55 388.19 501.957 386.644 505.16 386.542C505.449 386.586 505.754 386.6 506.076 386.574L506.19 386.566C506.396 386.582 506.596 386.609 506.797 386.635C506.433 386.65 506.113 386.712 505.832 386.814C504.109 387.442 503.854 389.551 503.875 390.865C503.875 390.981 503.945 391.105 504.053 391.173C504.118 391.222 504.182 391.236 504.231 391.218C504.261 391.207 504.286 391.184 504.302 391.149C504.724 390.323 505.254 389.723 505.861 389.336C506.228 389.104 506.578 388.933 506.914 388.811C508.495 388.235 509.712 388.765 510.617 389.142C513.633 413.84 516.525 438.401 515.691 463.413C512.709 461.108 509.046 460.107 505.292 461.34C505.028 461.427 504.768 461.517 504.514 461.609C491.329 466.408 492.137 478.861 495.232 486.179C497.864 492.407 498.27 498.225 498.326 499.974C498.334 500.088 498.388 500.193 498.491 500.246C498.581 500.299 498.674 500.308 498.765 500.275C498.78 500.269 498.795 500.263 498.81 500.255L511.943 493.24C511.273 495.943 510.521 498.601 509.681 501.225C507.154 502.41 504.586 503.844 501.613 505.491C501.515 505.543 501.463 505.628 501.444 505.735C501.435 505.847 501.469 505.942 501.548 506.021C502.947 507.306 504.495 509.119 506.14 511.038C505.694 512.139 505.242 513.225 504.773 514.31C503.014 512.948 500.972 511.722 498.639 510.445C498.551 510.395 498.455 510.39 498.367 510.422C498.33 510.435 498.295 510.455 498.262 510.482C496.49 512.05 482.123 525.354 493.116 534.646C493.414 534.894 493.707 535.128 493.994 535.348C484.4 551.626 472.71 566.963 461.333 582.428C439.126 612.676 423.425 640.208 423.393 678.445C421.145 667.474 421.078 656.15 423.353 644.895C427.178 628.058 428.525 610.578 424.804 593.597C422.23 581.889 417.436 571.595 411.713 561.806C415.705 555.335 414.21 547.621 402.536 536.933C397.737 532.539 394.209 530.924 391.618 530.721C389.935 528.06 388.283 525.371 386.701 522.624C385.734 520.948 384.777 519.278 383.825 517.598C385.182 517.989 386.673 517.967 387.999 517.485C389.685 516.871 391.103 515.512 391.636 513.309C393.227 506.748 388.125 502.956 386.655 502.02C386.519 501.937 386.357 501.924 386.216 501.976C386.135 502.005 386.062 502.055 386.003 502.124C384.078 504.437 380.824 507.366 379.82 510.382C378.904 508.688 378.003 506.989 377.117 505.284C379.87 503.717 382.677 501 384.479 499.58C384.598 499.495 384.661 499.373 384.667 499.23C384.68 499.083 384.635 498.959 384.538 498.853C383.124 497.34 377.939 492.249 373.294 493.524C373.941 492.815 374.561 492.074 375.15 491.32C377.626 492.828 380.55 493.624 383.315 494.67C383.43 494.709 383.547 494.709 383.658 494.669C383.683 494.66 383.709 494.648 383.734 494.634C383.872 494.559 383.956 494.445 383.984 494.294C384.384 492.221 385.508 485.082 382.817 480.977C382.498 480.487 382.124 480.008 381.702 479.555C383.83 474.494 385.523 469.192 387.447 464.23C387.517 464.055 387.588 463.863 387.638 463.704C389.742 460.628 389.325 455.097 389.682 451.561C389.857 449.736 390.071 447.905 390.402 446.098C390.796 443.869 391.263 439.811 389.568 437.985C389.38 440.621 389.48 443.384 389.518 446.021C389.632 453.523 385.79 458.145 385.325 463.739C384.889 468.841 383.043 473.767 380.454 478.365C377.757 476.105 374.114 474.706 371.734 475.572C370.654 475.965 369.835 476.823 369.481 478.279C368.33 483.06 369.606 486.176 372.603 489.298C371.921 490.094 371.231 490.869 370.532 491.621C361.952 472.088 358.836 456.906 357.005 439.71L357.049 439.694C357.053 439.692 357.056 439.692 357.06 439.69C357.627 439.484 357.434 437.59 358.675 435.397C359.062 434.724 359.611 434.2 360.321 433.892C360.391 433.858 360.411 433.751 360.364 433.644C360.321 433.526 360.218 433.448 360.131 433.438C359.423 433.388 358.852 433.463 358.392 433.613C358.484 432.816 358.491 432.016 358.384 431.241C358.101 429.142 357.079 426.88 355.781 425.209L355.702 425.105C355.337 420.428 354.985 415.513 354.573 410.271C354.354 407.476 354.129 404.692 353.88 401.907C353.569 398.473 353.093 394.974 352.432 391.468C352.985 391.55 353.776 391.668 354.644 392.092C355.127 392.323 355.515 392.68 355.763 393.155C355.785 393.197 355.84 393.214 355.903 393.191C355.913 393.187 355.925 393.182 355.936 393.175C356.014 393.139 356.064 393.07 356.067 393.011C356.067 392.255 355.887 391.739 355.628 391.393C356.202 391.417 356.771 391.384 357.321 391.276C357.674 391.202 358.031 391.099 358.387 390.969C359.475 390.573 360.541 389.937 361.369 389.204C362.889 387.853 361.998 385.062 360.918 384.126C360.579 383.834 360.027 383.62 359.418 383.476C359.66 381.484 358.161 379.994 355.563 380.94C355.462 380.976 355.361 381.016 355.257 381.06C352.01 382.433 353.048 385.08 353.182 387.024C353.165 387.205 353.165 387.388 353.185 387.58L353.192 387.644C353.188 387.77 353.177 387.899 353.163 388.02C353.076 386.847 352.181 386.466 351.347 386.363C347.591 370.682 340.049 355.391 327.428 345.711C335.072 354.843 341.048 364.872 344.977 376.145C348.363 385.904 351.039 399.876 352.512 410.473C353.066 414.94 353.424 419.437 353.692 423.943C352.589 423.709 351.349 423.876 350.301 424.257C349.526 424.539 348.857 424.938 348.424 425.378C347.662 426.138 347.161 427.773 346.962 429.258C346.729 429.319 346.508 429.388 346.299 429.464C342.873 430.711 342.533 433.929 345.252 435.679C348.4 437.707 347.866 437.794 348.565 438.844C348.876 439.311 349.473 439.238 350.158 438.988C350.198 438.974 350.238 438.958 350.279 438.943C350.059 439.571 349.999 440.25 349.99 440.776C349.988 440.884 350.046 440.996 350.144 441.06C350.201 441.098 350.257 441.109 350.3 441.093C350.325 441.084 350.347 441.066 350.361 441.04C350.757 440.323 351.234 439.808 351.773 439.487C352.06 439.316 352.334 439.187 352.597 439.091C353.254 438.852 353.838 438.826 354.353 438.905C354.906 453.185 355.573 467.457 359.424 481.233C362.807 493.702 367.919 505.533 374.644 516.478C370.028 516.28 364.309 518.578 357.615 519.428C355.843 519.65 354.257 520.043 352.856 520.553C345.233 523.327 343.092 529.572 346.467 530.821C350.469 532.297 364.313 528.953 371.563 530.244C377.001 531.214 379.671 534.67 380.673 536.349C380.742 536.474 380.88 536.532 381.02 536.506C381.038 536.502 381.056 536.497 381.072 536.491C381.185 536.45 381.263 536.35 381.277 536.229C381.633 533.74 382.318 530.849 382.601 528.046C383.865 529.712 385.133 531.37 386.413 533.039C385.409 534.343 385.073 535.703 385.076 535.711C388.513 543.008 389.759 542.048 396.531 547.302C402.395 551.853 400.522 569.648 405.882 567.697C406.469 567.483 407.144 567.032 407.924 566.301C408.396 565.863 408.836 565.429 409.261 564.975C414.574 574.05 418.77 583.705 420.774 594.416C423.758 610.785 421.519 627.484 417.158 643.395C415.759 648.931 414.871 654.504 414.499 660.081C411.616 655.839 406.781 654.001 403.254 655.285C402.843 655.434 402.45 655.626 402.08 655.861C400.16 653.669 398.246 651.49 396.404 649.303C391.67 643.716 384.847 640.882 379.137 636.513C376.579 634.553 373.242 632.644 370.061 632.007C372.592 634.077 375.755 635.783 378.668 637.257C383.395 639.674 386.974 643.621 390.786 647.269C390.285 647.011 389.255 646.738 388.205 645.883C387.767 645.526 387.458 645.065 387.318 644.519C387.304 644.457 387.229 644.435 387.146 644.457C387.131 644.459 387.116 644.463 387.102 644.469C387.035 644.493 386.98 644.543 386.971 644.594C386.85 645.105 386.826 645.52 386.878 645.867C386.313 645.707 385.752 645.603 385.181 645.587C384.071 645.55 382.855 645.778 381.754 646.179C381.321 646.337 380.905 646.521 380.519 646.727C378.626 647.732 378.873 650.807 379.754 652.041C380.211 652.68 381.32 653.24 382.366 653.557C382.572 655.918 384.103 656.943 385.569 656.409C385.987 656.257 386.401 655.977 386.778 655.566C388.031 654.193 388.429 653.946 388.823 653.803C388.882 653.781 388.942 653.762 389.004 653.741C389.057 653.725 389.112 653.708 389.171 653.687C389.254 653.656 389.345 653.619 389.449 653.571C389.85 653.392 389.849 652.911 389.727 652.348C390.154 652.583 390.639 652.706 391.023 652.783L391.236 652.705L391.251 652.542C390.787 652.179 390.472 651.77 390.307 651.339C389.462 649.155 391.204 648.255 391.096 647.572L391.093 647.565C392.313 648.724 393.568 649.845 394.891 650.876C396.253 651.926 397.546 653.059 398.786 654.252C399.585 655.033 400.351 655.834 401.094 656.644C400.978 656.76 400.87 656.875 400.761 657.006C395.88 662.679 392.609 666.063 399.953 673.368C405.396 678.781 407.57 684.661 408.334 687.332C408.414 687.619 408.629 687.823 408.924 687.882C409.071 687.912 409.214 687.902 409.345 687.854C409.472 687.808 409.588 687.726 409.683 687.614C412.13 684.638 413.83 682.05 415.001 678.899L415.273 679.506C415.516 681.112 415.792 682.715 416.122 684.307C414.292 686.742 413.393 689.246 413.041 690.404C412.931 690.785 413.117 691.182 413.474 691.344C415.029 692.031 416.768 692.953 418.608 693.852C419.414 696.384 420.334 698.891 421.362 701.374C421.713 702.202 422.077 703.017 422.452 703.819C418.97 700.143 413.335 696.894 410.309 694.697C410.127 694.564 409.918 694.515 409.702 694.561C409.658 694.569 409.615 694.58 409.575 694.594C409.411 694.654 409.283 694.767 409.185 694.923C407.328 697.991 400.761 710.011 407.734 716.113C410.865 718.854 414.963 719.03 418.438 717.765C421.786 716.546 424.556 713.991 425.328 711.106C425.462 710.608 425.521 710.104 425.497 709.606C430.604 718.365 437.328 725.929 444.562 733.158C439.67 732.363 434.719 731.797 429.714 731.466C415.555 730.797 401.358 729.135 387.563 725.906C388.782 725.715 389.9 725.432 390.932 725.056C394.902 723.611 397.602 720.81 399.956 716.768C403.167 711.278 402.903 704.778 403.441 698.518C403.454 698.28 403.377 698.068 403.216 697.901C403.047 697.731 402.834 697.65 402.593 697.671C400.607 697.841 395.731 698.398 391.082 700.091C388.053 701.193 385.121 702.777 383.145 705.049C378.744 710.099 376.648 719.519 379.683 723.863C376.821 723.053 373.989 722.164 371.179 721.202C370.063 719.116 368.455 717.141 366.353 715.406C354.251 705.372 356.38 705.103 353.779 700.193C352.585 697.951 350.148 698.169 347.37 699.18C345.993 699.682 344.532 700.378 343.096 701.065C341.661 701.749 340.249 702.429 338.974 702.893C338.475 703.074 337.997 703.223 337.547 703.326C337.135 703.426 336.724 703.484 336.322 703.522C332.482 700.8 328.807 697.892 325.281 694.847C325.981 695.082 326.736 695.397 327.547 695.8C330.784 697.397 333.299 697.578 335.484 696.783C339.214 695.425 341.984 691.225 345.747 686.367C351.726 678.667 346.61 680.313 343.65 664.716C340.682 649.122 328.118 654.592 322.245 655.966C321.952 656.034 321.663 656.121 321.379 656.224C315.987 658.186 312.426 666.118 312.638 669.174C312.862 672.391 311.173 679.735 316.373 685.211C317.324 686.203 317.892 687.259 318.175 688.311C314.519 684.749 311.014 681.031 307.629 677.187C308.316 670.881 309.924 664.571 305.29 663.159C302.726 662.371 299.525 662.773 296.288 663.353C293.036 659.119 289.875 654.795 286.765 650.427C290.242 648.339 291.766 644.104 293.191 639.414L293.813 632.584C293.827 632.463 293.769 632.35 293.666 632.296C292.426 631.594 284.567 627.488 276.684 630.357C275.992 630.609 275.3 630.914 274.612 631.281C274.346 631.419 274.094 631.569 273.843 631.726C269.562 625.442 265.291 619.162 260.934 613.013C255.798 605.794 250.28 598.921 244.385 592.401C245.609 592.489 246.678 592.347 247.574 592.021C250.292 591.032 251.419 588.349 250.473 585.251C248.786 579.75 250.006 577.304 249.25 574.953C248.735 573.354 246.838 573.347 244.546 573.259C240.655 573.114 237.073 571.651 233.391 570.482C233.318 570.462 233.242 570.465 233.173 570.49C233.155 570.496 233.137 570.504 233.12 570.514C233.033 570.57 232.986 570.646 232.964 570.745C232.755 571.976 232.159 576.114 232.674 580.38C231.312 579.081 229.931 577.797 228.53 576.529C228.651 574.326 228.693 572.25 228.863 570.618C228.873 570.531 228.848 570.44 228.789 570.37C228.731 570.3 228.651 570.263 228.557 570.256C227.671 570.196 225.119 570.103 221.611 570.507C220.954 569.957 220.297 569.407 219.628 568.87C222.922 567.671 226.063 566.76 227.195 566.448C227.204 566.445 227.213 566.442 227.221 566.439C227.314 566.405 227.386 566.337 227.42 566.241C227.449 566.139 227.444 566.033 227.377 565.941L223.061 559.653C218.483 552.986 214.062 553.623 207.132 554.351C206.285 554.439 205.461 554.638 204.675 554.924C203.864 555.22 203.091 555.607 202.37 556.059C201.688 555.601 200.999 555.146 200.31 554.69C190.065 547.951 191.381 548.029 180.202 543.133L171.297 533.298C169.066 531.368 166.949 529.455 164.91 527.506C165.715 527.012 166.765 526.364 168.132 525.866C168.462 525.746 168.81 525.635 169.178 525.536C170.255 525.253 171.35 525.295 172.371 525.704C172.408 525.717 172.448 525.715 172.487 525.701C172.559 525.674 172.631 525.604 172.679 525.5C172.744 525.335 172.734 525.148 172.65 525.054C171.987 524.282 171.343 523.768 170.729 523.452C171.633 522.74 172.459 521.95 173.144 521.069C174.999 518.658 176.294 515.345 176.703 512.338C177.276 508.158 172.112 504.995 169.138 504.973C168.587 504.972 167.956 505.113 167.294 505.354C166.099 505.789 164.804 506.549 163.701 507.383C161.523 506.078 159.523 505.86 158.016 506.408C155.972 507.151 154.839 509.307 155.407 512.08C156.23 516.051 156.074 516.764 155.791 517.631C154.823 516.43 153.875 515.197 152.941 513.908C150.243 511.243 147.964 508.109 146.32 504.687C143.198 498.279 136.468 494.465 133.832 487.748C132.73 484.926 130.856 481.354 128.527 479.36C128.622 482.449 130.651 486.131 132.551 488.497C137.044 494.106 137.978 501.924 143.389 506.884C146.22 509.459 148.754 512.333 151.225 515.264C152.595 517.499 153.834 519.739 155.079 521.928L154.949 522.051C154.846 522.154 154.786 522.334 154.818 522.489C154.842 522.646 154.94 522.735 155.051 522.695C155.195 522.659 155.323 522.62 155.463 522.595C158.588 528.054 161.85 533.18 167.444 537.184C142.265 526.21 115.49 518.409 90.696 506.805C74.497 498.934 53.542 487.378 39.684 476.878C23.689 464.729 10.756 449.945 0.136963 432.958Z"
                fill="white"
              />
              <path
                d="M490.993 708.204C485.886 698.238 480.089 688.826 471.471 681.405C466.532 677.205 461.177 673.689 455.499 670.89C449.12 665.222 443.322 658.849 439.486 651.154C438.845 649.854 438.268 648.523 437.776 647.159C435.743 641.577 432.003 636.583 431.031 630.635C430.593 627.919 430.043 624.943 429.036 622.378C428.727 625.094 429.396 628.265 430.31 630.821C432.349 636.527 432.863 642.731 436.126 647.967C440.336 654.682 444.234 661.979 449.239 668.145C441.893 665.308 434.1 663.603 426.042 663.099C412.155 662.498 398.178 659.992 385.815 653.382C365.564 642.432 354.213 622.185 341.284 604.101C333.012 592.555 322.727 582.743 310.814 575.008C294.041 563.952 273.896 559.613 255.824 551.238C247.698 547.327 237.179 541.58 230.218 536.349C222.186 530.295 215.682 522.917 210.328 514.43C216.336 531.239 232.654 543.372 248.595 550.126C250.766 551.044 252.943 551.945 255.124 552.839C280.125 563.08 295.8 568.466 316.282 586.599C308.321 590.279 298.756 593.263 290.102 591.284C285.493 590.214 280.799 592.107 274.808 590.085C272.701 589.375 270.507 588.583 268.35 588.051C269.376 589.886 272.75 590.555 274.639 590.81C276.176 591.014 277.699 591.311 279.213 591.643C282.141 592.264 286.47 594.023 289.477 593.131C289.616 593.131 289.795 593.123 289.951 593.114C299.428 592.543 309.869 593.217 318.506 588.603C325.003 594.563 331.048 601.003 336.993 607.555C352.464 624.62 363.581 644.454 384.116 656.405C396.781 663.768 411.151 667.188 425.648 668.452C435.265 669.526 444.332 672.496 452.553 677.129C421.865 667.303 395.74 672.809 365.745 682.835C332.48 693.995 299.296 706.487 263.826 697.808C262.86 697.566 261.896 697.319 260.935 697.061C232.939 689.794 207.605 676.779 181.375 664.985C174.473 662.079 167.255 660.093 159.886 658.799C142.308 655.767 124.317 658.853 106.667 656.009C130.376 665.099 155.534 654.791 180.776 666.329C202.678 676.72 221.957 690.566 244.611 698.235C237.942 699.895 231.221 702.002 225.455 705.558C221.415 708.061 214.52 711.524 209.69 710.086C207.51 709.436 205.268 709.013 203.02 708.669C195.999 707.632 189.128 709.197 182.181 709.986C181.38 710.129 175.243 712.054 174.075 712.413C171.844 713.096 167.4 714.533 165.122 714.432C168.505 716.186 180.692 710.651 182.252 710.474C188.492 710.02 194.796 710.215 201.055 710.322C196.611 716.196 184.757 727.715 182.846 733.427C181.475 737.415 179.826 741.308 177.32 744.73C175.981 746.563 174.466 749.179 174.498 751.516C175.746 749.48 176.878 747.238 177.907 745.081C180.263 740.147 183.535 739.261 184.985 732.73C186.615 725.444 196.037 720.167 201.485 713.897C205.975 708.73 203.862 710.837 211.043 711.363C215.995 711.725 222.072 708.913 226.16 706.79C233.309 703.102 241.539 701.667 249.332 699.726C252.726 700.72 256.2 701.568 259.776 702.236C295.353 708.947 330.62 697.489 364.322 687.809C355.306 699.567 341.54 715.834 326.536 718.947C317.039 720.953 308.368 723.487 299.885 728.417C298.721 729.087 297.577 729.805 296.522 730.638C295.745 731.242 294.975 731.926 294.463 732.778C293.819 733.442 287.059 737.171 285.972 737.745C282.493 739.58 278.943 741.431 275.191 742.648C278.865 742.923 283.267 740.119 286.36 738.48C287.852 737.688 293.911 734.284 294.847 733.062C297.301 729.51 305.742 727.009 309.681 725.697L320.813 721.987C322.789 721.281 324.783 720.617 326.794 720.015C335.871 717.714 343.842 712.017 350.782 705.929C357.314 700.173 363.273 693.681 368.418 686.641C384.308 682.174 400.556 678.612 417.145 678.747C423.152 678.84 429.076 679.445 434.896 680.509C428.696 681.476 410.496 684.708 406.082 689.547C403.996 691.844 401.729 693.976 399.328 695.941C392.589 701.461 386.78 708.232 379.093 712.514C375.574 714.466 371.949 716.366 368.537 718.497C372.405 717.619 376.255 715.376 379.459 713.092C386.591 707.992 394.507 703.693 400.488 697.165C402.599 694.845 404.722 692.536 406.798 690.187C409.943 686.639 420.247 685.013 424.748 684.311C430.665 683.377 436.627 682.897 442.569 682.188C448.416 683.679 454.146 685.624 459.74 687.967C474.948 694.334 488.8 719.953 489.767 735.627C465.295 688.426 451.779 719.676 431.349 704.142C427.713 701.378 422.968 698.694 418.453 697.81C422.056 700.726 426.55 703.122 430.684 705.206C467.113 723.658 465.21 689.264 490.99 747.063C492.593 757.592 495.51 767.969 499.739 778.024C509.422 800.67 524.492 820.449 541.77 837.852L556.066 832.649C538.57 814.884 522.338 795.394 511.61 772.732C500.614 749.204 497.189 723.474 502.248 697.945C507.586 674.051 509.403 649.265 504.031 625.209C495.296 586.2 469.134 558.29 449.624 524.803C442.138 511.939 434.88 498.971 428.622 485.521C440.412 474.013 444.636 456.923 450.368 442.013C450.462 441.767 450.564 441.485 450.636 441.261C453.595 436.893 452.975 429.055 453.465 424.043C453.702 421.446 454 418.852 454.455 416.284C455.005 413.124 455.646 407.373 453.223 404.794C452.981 408.523 453.137 412.446 453.205 416.186C453.403 426.824 447.981 433.389 447.356 441.325C446.133 456.212 436.486 470.036 426.538 480.935C423.993 475.203 421.642 469.375 419.544 463.426C407.616 432.405 406.152 398.45 403.468 365.687C403.143 361.735 402.804 357.785 402.434 353.838C399.702 324.837 388.534 292.498 364.626 274.32C375.517 287.22 384.048 301.401 389.676 317.361C394.528 331.184 398.401 350.975 400.544 365.996C403.469 388.881 402.828 412.37 405.149 435.395C402.597 427.447 396.946 422.796 391.74 416.733C390.026 414.004 388.372 411.23 387.039 408.291C384.448 402.674 378.418 399.912 375.076 394.858C373.668 392.73 371.234 390.15 368.785 389.281C369.78 391.664 372.162 394.085 374.146 395.699C378.854 399.539 380.181 405.923 384.519 410.078C386.837 412.279 388.766 414.912 390.208 417.764C394.83 424.077 397.976 430.309 401.038 437.491L406.634 447.168C407.687 457.392 407.958 456.316 410.726 466.275C417.126 489.3 427.589 510.796 441.905 529.93C464.341 559.858 491.046 588.352 498.317 626.397C502.639 649.586 499.556 673.277 493.461 695.858C492.44 699.958 491.618 704.078 490.993 708.204Z"
                fill="#765E44"
              />
              <path
                d="M493.112 596.177C490.693 596.545 487.356 596.321 485.547 593.013C482.494 587.429 476.17 586.893 473.645 585.883C471.121 584.872 463.185 585.831 460.572 590.187C457.958 594.543 450.335 603.22 462.081 609.612C473.827 616.005 471.196 619.687 478.912 616.879C486.629 614.07 492.375 612.841 491.164 604.702C490.469 600.036 491.869 597.881 493.358 596.765C493.481 596.673 493.523 596.515 493.464 596.374C493.405 596.234 493.262 596.154 493.112 596.177ZM497.862 580.701L493 589.936C492.947 590.037 492.855 590.099 492.743 590.11C492.63 590.122 492.528 590.079 492.456 589.992C491.577 588.929 488.811 585.987 484.068 584.586C478.219 582.856 470.638 583.232 470.71 578.439C470.781 573.647 475.854 567.942 476.71 563.431C477.565 558.92 484.743 556.194 489.09 554.725C493.435 553.257 504.998 554.156 503.999 567.004C503.001 579.852 500.275 575.168 497.862 580.701ZM512.198 582.801C515.38 579.891 519.957 576.308 524.257 575.126C531.902 573.025 540.296 571.107 541.332 557.092C542.368 543.076 537.409 529.091 523.867 538.278C510.324 547.465 508.938 546.152 509.087 556.554C509.206 564.835 507.469 572.786 506.786 580.984C506.353 586.188 506.317 588.179 512.198 582.801ZM510.593 597.133C512.755 598.898 516.706 603.089 518.313 611.046C520.579 622.268 536.218 623.395 539.321 625.675C542.424 627.955 558.207 621.984 562.019 615.596C565.831 609.208 565.753 594.006 556.044 589.812C549.067 586.798 540.277 585.264 532.716 586.131C524.935 587.024 517.463 591.205 510.749 595.14C510.393 595.347 510.182 595.686 510.15 596.096C510.118 596.506 510.275 596.873 510.593 597.133ZM497.79 603.336C499.279 606.154 502.506 611.391 507.475 614.991C514.574 620.135 529.926 622.788 523.597 638.587C517.268 654.386 501.829 653.187 496.898 640.889C491.968 628.59 491.202 630.233 487.935 626.876C484.667 623.519 492.366 618.444 494.627 614.666C496.89 610.888 494.978 606.69 495.515 603.69C495.608 603.17 496.003 602.784 496.525 602.702C497.048 602.62 497.542 602.868 497.79 603.336Z"
                fill="#D6E2ED"
              />
              <path
                d="M502.89 591.24C504.246 590.747 505.745 591.446 506.239 592.802C506.732 594.158 506.033 595.657 504.677 596.151C503.322 596.644 501.822 595.945 501.329 594.589C500.835 593.233 501.534 591.733 502.89 591.24ZM501.463 585.29C502.514 584.908 503.677 585.45 504.06 586.501C504.443 587.553 503.9 588.716 502.849 589.099C501.797 589.481 500.635 588.939 500.252 587.887C499.869 586.836 500.411 585.673 501.463 585.29ZM509.218 588.823C510.269 588.441 511.432 588.983 511.815 590.034C512.198 591.086 511.655 592.249 510.604 592.631C509.552 593.014 508.389 592.472 508.006 591.421C507.623 590.369 508.166 589.206 509.218 588.823ZM509.86 603.684C510.911 603.301 512.074 603.843 512.457 604.896C512.839 605.947 512.297 607.11 511.246 607.493C510.194 607.876 509.031 607.333 508.649 606.282C508.266 605.23 508.808 604.067 509.86 603.684ZM503.818 599.245C505.173 598.751 506.673 599.45 507.166 600.806C507.659 602.162 506.96 603.661 505.605 604.155C504.249 604.648 502.75 603.949 502.256 602.593C501.763 601.237 502.462 599.738 503.818 599.245ZM494.968 590.208C496.323 589.715 497.823 590.414 498.317 591.77C498.81 593.125 498.11 594.625 496.755 595.118C495.399 595.612 493.899 594.913 493.406 593.557C492.913 592.201 493.612 590.702 494.968 590.208Z"
                fill="#A39885"
              />
              <path
                d="M347.909 609.617C347.907 609.617 337.478 608.904 344.393 623.947C351.307 638.991 358.588 640.276 366.568 635.836C374.548 631.396 356.635 628.32 354.26 621.796C351.791 615.01 352.879 614.255 347.909 609.617ZM359.816 618.23C359.776 618.151 359.776 618.066 359.814 617.987C359.852 617.907 359.918 617.854 360.005 617.835C374.723 614.575 381.145 610.195 389.515 625.852C396.882 639.632 387.839 640.048 378.174 635.898C366.625 630.938 360.813 620.216 359.816 618.23ZM359.607 605.268C360.847 603.788 367.769 595.499 372.122 589.727C376.919 583.369 389.941 583.241 398.708 592.543C407.474 601.844 400.804 616.783 386.957 614.116C377.749 612.344 367.452 611.147 359.66 605.675L359.545 605.484C359.534 605.403 359.555 605.33 359.607 605.268ZM353.32 602.983C353.201 600.653 353.084 592.65 356.244 583.591C360.005 572.805 361.935 574.409 368.831 573.821C375.728 573.232 384.152 574.202 374.943 580.052C365.734 585.903 367.058 584.075 366.027 589.255C365.023 594.299 357.598 598.902 353.804 603.153C353.728 603.239 353.613 603.269 353.505 603.231C353.396 603.193 353.325 603.098 353.32 602.983ZM349.557 606.25C349.637 606.34 349.65 606.465 349.591 606.57C349.533 606.675 349.42 606.729 349.302 606.709C344.269 605.845 336.888 605.92 335.163 600.584C333.504 595.456 338.588 590.531 341.915 583.394C346.011 574.611 353.776 573.8 353.932 577.39C354.087 580.98 347.834 591.22 347.004 597.375C346.382 601.986 348.47 605.018 349.557 606.25Z"
                fill="#D6E2ED"
              />
              <path
                d="M356.334 604.85C355.398 605.191 354.915 606.225 355.256 607.161C355.597 608.097 356.631 608.58 357.568 608.239C358.503 607.899 358.986 606.863 358.645 605.927C358.304 604.992 357.27 604.509 356.334 604.85ZM355.089 609.307C354.154 609.648 353.671 610.683 354.011 611.619C354.352 612.554 355.387 613.038 356.323 612.697C357.259 612.356 357.741 611.321 357.401 610.385C357.06 609.449 356.025 608.967 355.089 609.307ZM352.484 604.786C351.922 604.99 351.633 605.611 351.838 606.173C352.042 606.734 352.662 607.024 353.224 606.819C353.785 606.615 354.075 605.994 353.871 605.433C353.666 604.871 353.045 604.581 352.484 604.786ZM360.359 610.077C359.798 610.281 359.508 610.901 359.712 611.463C359.917 612.024 360.538 612.314 361.099 612.11C361.66 611.905 361.95 611.284 361.746 610.723C361.541 610.161 360.92 609.872 360.359 610.077ZM351.599 608.946C351.038 609.15 350.748 609.771 350.953 610.333C351.157 610.895 351.778 611.183 352.339 610.979C352.9 610.775 353.19 610.154 352.986 609.593C352.781 609.031 352.16 608.742 351.599 608.946ZM355.976 613.59C355.415 613.795 355.125 614.416 355.33 614.978C355.534 615.539 356.155 615.828 356.717 615.624C357.278 615.42 357.567 614.799 357.363 614.238C357.158 613.676 356.538 613.386 355.976 613.59Z"
                fill="#A39885"
              />
              <path
                d="M280.348 701.256L290.165 691.738C290.237 691.669 290.265 691.577 290.244 691.48C290.223 691.384 290.16 691.31 290.067 691.278C288.678 690.778 284.114 688.957 279.796 685.24C274.626 680.788 264.563 676.87 257.278 686.91C249.993 696.951 267.856 713.864 280.348 701.256ZM292.201 686.474C292.175 686.559 292.116 686.621 292.032 686.652C291.949 686.683 291.864 686.674 291.788 686.627C287.388 683.866 276.746 686.08 275.762 670.482C274.754 654.513 281.929 657.859 288.827 661.498C295.726 665.137 299.168 671.957 297.071 674.641C295.216 677.015 292.748 684.72 292.201 686.474ZM303.556 689.354C310.89 689.468 317.259 689.016 318.538 679.104C319.816 669.192 308.595 663.915 301.648 670.665C295.23 676.902 296.861 686.351 297.147 687.754C297.169 687.864 297.249 687.945 297.359 687.97L303.556 689.354ZM298.517 693.932C300.23 692.916 314.606 684.815 319.228 696.029C324.147 707.961 310.797 711.093 307.869 709.376C301.327 705.54 299.715 701.089 298.386 694.223C298.364 694.106 298.414 693.993 298.517 693.932ZM294.086 695.42C296.327 700.258 302.84 707.93 301.585 712.945C300.448 717.492 294.812 722.477 290.624 723.425C285.039 724.691 277.465 723.128 280.952 712.935C283.889 704.349 287.646 700.992 293.644 695.335C293.71 695.271 293.796 695.247 293.886 695.264C293.977 695.281 294.047 695.336 294.086 695.42Z"
                fill="#D6E2ED"
              />
              <path
                d="M294.404 691.456C295.084 691.208 295.837 691.559 296.084 692.239C296.332 692.919 295.981 693.671 295.3 693.919C294.621 694.166 293.868 693.815 293.621 693.136C293.373 692.456 293.724 691.703 294.404 691.456ZM295.692 694.617C296.074 694.478 296.496 694.676 296.635 695.057C296.773 695.438 296.576 695.86 296.195 695.998C295.814 696.137 295.392 695.941 295.253 695.559C295.115 695.178 295.311 694.756 295.692 694.617ZM290.622 693.881C291.003 693.742 291.425 693.939 291.564 694.32C291.703 694.702 291.506 695.123 291.125 695.262C290.743 695.401 290.322 695.205 290.183 694.823C290.044 694.442 290.241 694.02 290.622 693.881ZM289.365 687.787C289.747 687.648 290.169 687.845 290.308 688.227C290.447 688.608 290.25 689.029 289.868 689.168C289.487 689.307 289.065 689.111 288.927 688.729C288.788 688.348 288.985 687.926 289.365 687.787ZM291.649 689.702C292.031 689.563 292.453 689.759 292.592 690.141C292.73 690.522 292.534 690.944 292.152 691.083C291.771 691.222 291.349 691.025 291.21 690.643C291.072 690.262 291.269 689.84 291.649 689.702ZM297.389 689.877C297.77 689.738 298.192 689.935 298.33 690.316C298.469 690.698 298.273 691.119 297.891 691.258C297.51 691.396 297.088 691.2 296.95 690.819C296.811 690.438 297.007 690.015 297.389 689.877ZM293.805 686.375C294.486 686.127 295.238 686.478 295.485 687.158C295.733 687.839 295.382 688.59 294.702 688.838C294.022 689.085 293.27 688.735 293.022 688.055C292.774 687.375 293.125 686.623 293.805 686.375Z"
                fill="#A39885"
              />
              <path
                d="M405.288 495.259L409.632 492.656C409.725 492.6 409.776 492.503 409.767 492.395C409.679 491.311 409.001 485.432 404.414 483.102C399.352 480.531 394.684 484.053 395.032 489.492C395.381 494.93 399.758 497.464 405.288 495.259ZM408.852 485.805C404.682 480.414 406.331 477.031 408.694 471.661C411.057 466.29 418.93 464.193 419.663 466.997C420.396 469.801 424.742 477.527 421.154 480.848C418.026 483.742 414.173 489.453 413.235 490.871C413.184 490.949 413.105 490.993 413.013 490.996C412.921 490.999 412.84 490.961 412.783 490.888L408.852 485.805ZM415.94 492.946L415.974 493.161L416.153 493.286C420.61 494.221 428.693 497.474 432.578 494.704C436.045 492.231 438.621 486.215 435.076 481.922C430.444 476.315 421.708 480.262 419.183 484.924C417.072 488.819 416.177 492.005 415.94 492.946ZM415.195 496.608C417.244 496.903 428.611 498.867 429.72 506.23C430.941 514.326 426.311 517.163 422.327 514.391C418.343 511.618 416.071 511.966 414.383 510.757C413.227 509.928 413.713 508.413 414.234 506.546C415.117 503.389 414.87 500.137 414.878 496.882C414.879 496.799 414.911 496.728 414.974 496.673L415.195 496.608ZM412.278 496.751C412.352 496.798 412.396 496.871 412.404 496.96C412.413 497.048 412.382 497.127 412.317 497.188C410.268 499.111 411.932 501.757 406.934 510.589C401.736 519.774 396.482 519.575 394.755 514.83C393.028 510.085 394.868 507.496 399.627 501.062C402.287 497.466 408.272 494.177 412.278 496.751Z"
                fill="#D6E2ED"
              />
              <path
                d="M413.034 492.071C413.362 491.952 413.725 492.121 413.844 492.45C413.964 492.778 413.795 493.14 413.467 493.26C413.138 493.38 412.775 493.21 412.656 492.882C412.536 492.554 412.705 492.191 413.034 492.071ZM415.414 494.072C415.66 493.982 415.933 494.108 416.023 494.355C416.112 494.602 415.985 494.874 415.738 494.964C415.492 495.053 415.22 494.926 415.13 494.68C415.04 494.433 415.168 494.161 415.414 494.072ZM410.276 493.63C410.522 493.54 410.794 493.667 410.884 493.913C410.974 494.16 410.846 494.432 410.6 494.522C410.354 494.611 410.081 494.484 409.992 494.238C409.902 493.992 410.029 493.72 410.276 493.63ZM412.767 495.324C413.014 495.234 413.286 495.361 413.376 495.608C413.465 495.854 413.339 496.126 413.092 496.216C412.845 496.306 412.574 496.178 412.484 495.932C412.394 495.686 412.521 495.413 412.767 495.324ZM414.762 492.213C415.008 492.124 415.28 492.251 415.37 492.497C415.459 492.744 415.333 493.016 415.086 493.106C414.84 493.196 414.568 493.068 414.478 492.822C414.389 492.575 414.515 492.303 414.762 492.213ZM411.55 491.913C411.796 491.824 412.069 491.95 412.158 492.197C412.248 492.444 412.121 492.716 411.875 492.805C411.628 492.895 411.356 492.768 411.266 492.522C411.176 492.275 411.304 492.003 411.55 491.913ZM411.706 493.711C412.035 493.592 412.398 493.761 412.517 494.089C412.637 494.418 412.468 494.78 412.139 494.9C411.811 495.02 411.448 494.851 411.328 494.522C411.209 494.194 411.378 493.831 411.706 493.711ZM413.815 493.955C414.143 493.836 414.507 494.005 414.626 494.333C414.746 494.662 414.576 495.025 414.248 495.144C413.919 495.264 413.557 495.095 413.437 494.766C413.318 494.438 413.487 494.075 413.815 493.955Z"
                fill="#A39885"
              />
              <path
                d="M473.338 665.396C474.403 662.834 478.352 654.223 484.264 651.686C491.239 648.693 503.462 651.07 500.796 658.41C498.588 664.488 494.913 666.966 489.339 668.198C484.106 669.357 478.958 667.473 473.798 666.287C473.602 666.242 473.453 666.125 473.361 665.947C473.269 665.77 473.262 665.581 473.338 665.396ZM465.041 663.926C465.198 664.065 465.391 664.118 465.597 664.079C465.803 664.04 465.964 663.92 466.06 663.734C470.595 654.892 482.663 641.778 470.739 632.783C464.154 627.815 455.096 636.727 453.528 643.529C451.693 651.5 462.279 661.483 465.041 663.926ZM463.564 667.334C463.773 667.472 463.88 667.699 463.853 667.948C463.827 668.198 463.675 668.397 463.442 668.49C458.152 670.586 454.421 671.155 447.815 669.802C437.016 667.59 435.374 655.902 441.182 653.447C446.99 650.991 450.554 649.24 454.518 657.01C457.46 662.779 461.616 666.038 463.564 667.334ZM464.815 671.906C462.532 671.863 454.207 672.301 451.19 680.632C448.034 689.342 460.21 695.314 465.177 688.288C467.951 684.361 465.971 677.235 465.455 672.491C465.42 672.161 465.148 671.912 464.815 671.906ZM469.432 669.973C469.246 670.017 469.104 670.126 469.01 670.291C468.918 670.458 468.901 670.637 468.96 670.818C470.566 675.691 472.619 686.819 478.259 687.094C483.383 687.343 489.543 680.586 486.808 674.265C483.708 667.102 472.377 669.273 469.432 669.973Z"
                fill="#D6E2ED"
              />
              <path
                d="M468.468 665.527C469.008 665.331 469.605 665.609 469.801 666.149C469.998 666.688 469.72 667.286 469.18 667.483C468.64 667.679 468.043 667.4 467.846 666.86C467.65 666.321 467.928 665.723 468.468 665.527ZM465.436 665.789C465.708 665.691 466.007 665.83 466.106 666.102C466.205 666.373 466.066 666.674 465.794 666.773C465.523 666.871 465.223 666.731 465.124 666.459C465.025 666.188 465.165 665.888 465.436 665.789ZM470.394 663.53C470.666 663.431 470.966 663.571 471.064 663.842C471.163 664.113 471.023 664.414 470.752 664.513C470.481 664.612 470.181 664.471 470.082 664.2C469.983 663.929 470.123 663.629 470.394 663.53ZM471.506 666.584C471.976 666.413 472.497 666.655 472.669 667.126C472.84 667.597 472.597 668.118 472.127 668.289C471.656 668.46 471.135 668.217 470.964 667.747C470.792 667.276 471.035 666.755 471.506 666.584ZM466.034 667.778C466.699 667.536 467.436 667.879 467.679 668.545C467.921 669.21 467.577 669.947 466.911 670.189C466.246 670.431 465.51 670.088 465.268 669.423C465.025 668.756 465.368 668.02 466.034 667.778Z"
                fill="#A39885"
              />
              <path
                d="M314.962 598.077C313.193 597.865 307.178 596.927 304.577 593.714C301.509 589.923 300.846 581.95 305.849 582.318C309.994 582.622 312.167 584.462 313.901 587.693C315.531 590.726 315.265 594.239 315.433 597.637C315.438 597.765 315.393 597.879 315.299 597.967C315.205 598.053 315.089 598.092 314.962 598.077ZM315.501 603.464C315.561 603.343 315.559 603.214 315.499 603.093C315.439 602.973 315.337 602.895 315.204 602.868C308.945 601.607 298.729 596.433 295.249 605.377C293.326 610.316 300.418 614.363 304.898 614.143C310.147 613.887 314.473 605.599 315.501 603.464ZM317.866 603.782C317.915 603.629 318.038 603.524 318.196 603.497C318.355 603.47 318.505 603.529 318.604 603.657C320.822 606.561 321.825 608.77 322.141 613.09C322.66 620.155 315.718 623.211 313.186 620.048C310.654 616.883 308.949 614.986 313.062 611.179C316.115 608.352 317.405 605.214 317.866 603.782ZM320.476 602.211C320.848 603.63 322.572 608.702 328.249 609.114C334.187 609.544 335.754 600.972 330.542 599.128C327.63 598.098 323.569 600.566 320.725 601.713C320.528 601.792 320.421 602.004 320.476 602.211ZM318.475 599.694C318.534 599.801 318.626 599.87 318.745 599.899C318.863 599.927 318.977 599.906 319.078 599.837C321.812 597.994 328.334 594.783 327.52 591.247C326.779 588.035 321.526 585.405 318.095 588.2C314.206 591.366 317.527 597.995 318.475 599.694Z"
                fill="#D6E2ED"
              />
              <path
                d="M315.893 601.065C315.677 600.765 315.745 600.347 316.045 600.132C316.344 599.916 316.761 599.985 316.977 600.284C317.193 600.583 317.125 601.001 316.826 601.217C316.527 601.432 316.108 601.365 315.893 601.065ZM316.584 602.894C316.476 602.744 316.511 602.534 316.661 602.426C316.811 602.317 317.022 602.35 317.13 602.501C317.238 602.652 317.204 602.863 317.054 602.971C316.904 603.08 316.693 603.045 316.584 602.894ZM314.321 600.224C314.213 600.073 314.248 599.863 314.399 599.755C314.549 599.646 314.759 599.679 314.868 599.83C314.977 599.98 314.942 600.191 314.791 600.3C314.64 600.408 314.43 600.374 314.321 600.224ZM316.016 599.004C315.828 598.742 315.887 598.377 316.148 598.189C316.41 598 316.775 598.06 316.963 598.321C317.15 598.582 317.091 598.946 316.83 599.135C316.569 599.323 316.204 599.264 316.016 599.004ZM317.71 602.177C317.976 602.547 318.491 602.631 318.861 602.365C319.23 602.099 319.314 601.583 319.047 601.214C318.782 600.845 318.267 600.76 317.896 601.026C317.527 601.293 317.444 601.808 317.71 602.177Z"
                fill="#A39885"
              />
              <path
                d="M397.524 696.52C397.083 696.337 396.231 695.845 395.578 694.62C394.655 692.894 392.039 693.477 391.419 693.256C390.798 693.034 388.507 694.786 388.195 696.019C387.885 697.253 388.643 699.738 390.439 699.949C391.73 700.1 393.245 699.92 394.44 699.408C395.671 698.879 396.69 697.829 397.597 696.854L397.647 696.667L397.524 696.52Z"
                fill="#D6E2ED"
              />
              <path
                d="M397.22 696.183C396.707 695.995 395.706 695.703 394.724 695.846C393.319 696.05 391.341 697.615 390.043 694.728C388.744 691.84 390.549 690.07 392.616 691.086C394.685 692.103 394.561 691.789 395.33 691.826C396.101 691.863 395.91 693.5 396.141 694.283C396.372 695.068 397.102 695.387 397.42 695.852C397.475 695.933 397.48 696.033 397.435 696.109L397.22 696.183Z"
                fill="#D6E2ED"
              />
              <path
                d="M396.804 691.965C396.1 692.401 395.01 693.325 395.747 694.545C396.149 695.211 396.563 696.138 395.818 697.571C395.575 698.038 395.51 698.722 396.151 699.63L396.331 699.69L396.448 699.585C396.389 699.114 396.49 698.658 396.722 698.242C397.485 696.887 398.553 696.39 398.47 696.026C398.34 695.457 396.701 695.29 396.689 693.313C396.687 692.926 396.805 692.511 397.059 692.077L396.999 691.956L396.804 691.965Z"
                fill="#B2CEDE"
              />
              <path
                d="M463.216 711.235C462.525 711.813 460.953 712.81 458.331 712.834C454.633 712.868 453.321 717.759 452.407 718.604C451.494 719.45 452.425 724.82 454.218 726.419C456.012 728.019 460.838 728.924 462.761 726.099C464.145 724.07 465.168 721.376 465.355 718.924C465.546 716.401 464.677 713.776 463.839 711.406C463.794 711.281 463.7 711.192 463.572 711.158C463.444 711.122 463.318 711.15 463.216 711.235Z"
                fill="#D6E2ED"
              />
              <path
                d="M463.565 710.83C462.484 711.472 460.34 712.587 458.053 712.891C454.782 713.326 449.632 711.582 447.922 717.652C446.213 723.721 451.059 725.939 455.309 722.875C459.56 719.808 459.414 720.457 461.144 719.943C462.873 719.431 461.745 716.528 461.931 714.95C462.118 713.373 463.638 712.366 464.159 711.325C464.249 711.144 464.218 710.956 464.085 710.843C463.947 710.728 463.745 710.723 463.565 710.83Z"
                fill="#D6E2ED"
              />
              <path
                d="M455.702 708.675C455.818 710.235 456.411 712.868 459.1 712.702C460.567 712.612 462.483 712.728 464.231 715.23C464.8 716.045 465.889 716.75 467.97 716.474C468.074 716.462 468.181 716.356 468.227 716.223C468.273 716.091 468.243 715.971 468.155 715.937C467.316 715.625 466.638 715.056 466.146 714.302C464.543 711.84 464.646 709.615 463.963 709.436C462.895 709.157 461.183 711.756 457.863 710.047C457.211 709.711 456.62 709.149 456.114 708.345C456.063 708.262 455.958 708.26 455.857 708.341C455.756 708.421 455.694 708.557 455.702 708.675Z"
                fill="#B2CEDE"
              />
              <path
                d="M436.32 642.218C436.742 641.992 437.661 641.644 439.022 641.912C440.943 642.291 442.148 639.896 442.711 639.555C443.275 639.215 443.368 636.332 442.61 635.311C441.852 634.29 439.447 633.305 438.148 634.562C437.214 635.465 436.395 636.753 436.034 638.003C435.666 639.29 435.835 640.744 436.016 642.063L436.128 642.219L436.32 642.218Z"
                fill="#D6E2ED"
              />
              <path
                d="M436.773 642.197C437.242 641.919 438.101 641.329 438.613 640.476C439.343 639.259 439.382 636.737 442.441 637.559C445.499 638.381 445.727 640.899 443.632 641.857C441.537 642.814 441.857 642.917 441.341 643.489C440.826 644.064 439.679 642.88 438.926 642.563C438.172 642.245 437.464 642.609 436.903 642.561C436.805 642.552 436.724 642.493 436.694 642.41C436.663 642.326 436.695 642.242 436.773 642.197Z"
                fill="#D6E2ED"
              />
              <path
                d="M440.302 644.544C440.41 643.723 440.385 642.294 438.973 642.093C438.202 641.983 437.222 641.717 436.585 640.233C436.376 639.75 435.888 639.268 434.78 639.188L434.62 639.29L434.627 639.446C435.028 639.698 435.318 640.065 435.492 640.508C436.059 641.958 435.768 643.099 436.103 643.264C436.626 643.525 437.792 642.36 439.331 643.601C439.632 643.844 439.878 644.2 440.054 644.671L440.187 644.7L440.302 644.544Z"
                fill="#B2CEDE"
              />
              <path
                d="M333.633 717.79C333.032 718.461 331.619 719.673 329.028 720.074C325.373 720.639 324.777 725.668 323.995 726.636C323.213 727.604 324.906 732.785 326.909 734.11C328.915 735.436 333.822 735.637 335.318 732.566C336.396 730.359 337.021 727.545 336.854 725.092C336.681 722.568 335.444 720.095 334.274 717.87C334.212 717.752 334.105 717.678 333.974 717.663C333.842 717.645 333.722 717.691 333.633 717.79Z"
                fill="#D6E2ED"
              />
              <path
                d="M333.919 717.339C332.942 718.13 330.98 719.541 328.76 720.171C325.586 721.071 320.239 720.086 319.419 726.338C318.599 732.589 323.714 734.089 327.48 730.444C331.245 726.8 331.195 727.462 332.833 726.707C334.471 725.95 332.936 723.24 332.894 721.652C332.853 720.064 334.211 718.848 334.578 717.744C334.642 717.552 334.584 717.369 334.434 717.277C334.283 717.182 334.082 717.208 333.919 717.339Z"
                fill="#D6E2ED"
              />
              <path
                d="M325.829 716.336C326.168 717.864 327.134 720.384 329.77 719.833C331.209 719.533 333.122 719.372 335.212 721.597C335.892 722.323 337.071 722.864 339.09 722.292C339.191 722.264 339.282 722.144 339.308 722.006C339.335 721.868 339.288 721.754 339.196 721.734C338.32 721.545 337.568 721.08 336.974 720.405C335.032 718.198 334.816 715.981 334.114 715.903C333.017 715.781 331.695 718.597 328.165 717.384C327.472 717.145 326.805 716.674 326.19 715.95C326.127 715.876 326.023 715.889 325.934 715.983C325.846 716.076 325.804 716.221 325.829 716.336Z"
                fill="#B2CEDE"
              />
              <path
                d="M216.882 708.881C216.673 708.26 216.413 706.936 217.086 705.158C218.036 702.647 215.072 700.473 214.741 699.634C214.408 698.794 210.533 698.009 208.979 698.801C207.426 699.594 205.545 702.62 206.948 704.665C207.957 706.133 209.51 707.534 211.118 708.305C212.776 709.097 214.779 709.201 216.604 709.257C216.701 709.261 216.783 709.219 216.841 709.141C216.898 709.064 216.913 708.971 216.882 708.881Z"
                fill="#B2CEDE"
              />
              <path
                d="M216.956 708.263C216.687 707.565 216.085 706.269 215.051 705.382C213.572 704.117 210.171 703.489 211.978 699.543C213.787 695.596 217.244 695.86 218.061 698.911C218.879 701.964 219.09 701.553 219.747 702.381C220.405 703.21 218.543 704.49 217.942 705.435C217.341 706.382 217.671 707.423 217.478 708.171C217.444 708.301 217.346 708.398 217.226 708.418C217.106 708.44 217 708.379 216.956 708.263Z"
                fill="#B2CEDE"
              />
              <path
                d="M220.935 704.027C219.849 703.695 217.911 703.403 217.318 705.265C216.993 706.281 216.41 707.546 214.259 708.07C213.558 708.241 212.794 708.792 212.433 710.272C212.415 710.345 212.458 710.446 212.535 710.512C212.614 710.579 212.702 710.589 212.748 710.538C213.18 710.053 213.744 709.744 214.382 709.61C216.469 709.174 217.947 709.827 218.246 709.413C218.717 708.766 217.41 706.923 219.438 705.126C219.836 704.774 220.372 704.522 221.05 704.392C221.118 704.379 221.148 704.307 221.12 704.219C221.092 704.13 221.017 704.052 220.935 704.027Z"
                fill="#B2CEDE"
              />
              <path
                d="M188.634 725.724C188.615 726.175 188.453 727.096 187.575 728.077C186.337 729.464 187.71 731.605 187.715 732.231C187.72 732.856 190.03 734.327 191.232 734.201C192.432 734.078 194.402 732.588 194.002 730.921C193.716 729.72 193.061 728.429 192.214 727.529C191.342 726.605 190.073 726.04 188.908 725.55L188.726 725.564L188.634 725.724Z"
                fill="#D6E2ED"
              />
              <path
                d="M188.601 725.456C188.475 726.076 188.163 727.25 187.502 728.202C186.557 729.564 184.167 730.887 185.845 733.574C187.521 736.263 189.982 735.213 190.283 732.598C190.582 729.982 190.772 730.254 191.168 729.439C191.563 728.624 190.103 728.061 189.58 727.458C189.055 726.855 189.196 725.948 188.985 725.403C188.949 725.309 188.87 725.256 188.782 725.269C188.693 725.28 188.622 725.355 188.601 725.456Z"
                fill="#B2CEDE"
              />
              <path
                d="M185.141 727.648C185.759 728.133 186.939 728.804 187.787 727.748C188.249 727.172 188.94 726.501 190.462 726.698C190.956 726.762 191.587 726.595 192.188 725.73L192.182 725.549L192.051 725.48C191.651 725.685 191.211 725.744 190.764 725.672C189.306 725.435 188.516 724.645 188.218 724.837C187.753 725.139 188.139 726.655 186.381 727.31C186.036 727.438 185.629 727.469 185.157 727.383L185.071 727.478L185.141 727.648Z"
                fill="#B2CEDE"
              />
              <path
                d="M196.739 672.516C196.522 671.807 196.268 670.289 197.093 668.288C198.256 665.46 194.955 662.889 194.605 661.922C194.255 660.956 189.868 659.939 188.073 660.791C186.279 661.639 184.038 665.026 185.571 667.393C186.671 669.099 188.393 670.743 190.2 671.674C192.057 672.632 194.335 672.814 196.408 672.935C196.52 672.942 196.617 672.9 196.683 672.814C196.752 672.728 196.771 672.623 196.739 672.516Z"
                fill="#B2CEDE"
              />
              <path
                d="M196.936 672.913C196.792 671.883 196.634 669.893 197.139 668.055C197.858 665.425 200.842 662.067 196.77 658.818C192.699 655.564 189.457 658.539 190.421 662.759C191.388 666.98 190.945 666.659 190.777 668.141C190.611 669.621 193.183 669.697 194.324 670.345C195.467 670.993 195.745 672.477 196.369 673.207C196.476 673.331 196.629 673.37 196.759 673.303C196.89 673.237 196.96 673.083 196.936 672.913Z"
                fill="#B2CEDE"
              />
              <path
                d="M201.103 667.622C199.878 667.208 197.682 666.814 196.944 668.915C196.544 670.061 195.839 671.479 193.371 672.007C192.568 672.178 191.682 672.782 191.224 674.451C191.2 674.534 191.244 674.65 191.332 674.728C191.418 674.805 191.52 674.822 191.572 674.765C192.08 674.227 192.73 673.895 193.464 673.762C195.854 673.332 197.511 674.125 197.869 673.664C198.423 672.943 196.995 670.802 199.364 668.825C199.829 668.437 200.444 668.168 201.222 668.042C201.303 668.029 201.335 667.95 201.305 667.847C201.278 667.742 201.195 667.652 201.103 667.622Z"
                fill="#B2CEDE"
              />
              <path
                d="M276.732 561.875C276.523 561.255 276.262 559.931 276.935 558.152C277.885 555.641 274.922 553.467 274.591 552.628C274.258 551.789 270.383 551.003 268.828 551.796C267.276 552.588 265.395 555.614 266.798 557.659C267.807 559.127 269.36 560.528 270.968 561.3C272.625 562.091 274.629 562.195 276.453 562.251C276.55 562.255 276.633 562.213 276.691 562.135C276.748 562.059 276.763 561.965 276.732 561.875Z"
                fill="#B2CEDE"
              />
              <path
                d="M276.806 561.257C276.537 560.559 275.935 559.262 274.901 558.376C273.422 557.111 270.021 556.483 271.828 552.537C273.637 548.59 277.094 548.854 277.911 551.905C278.729 554.958 278.94 554.547 279.597 555.375C280.254 556.204 278.393 557.484 277.793 558.428C277.191 559.376 277.521 560.417 277.328 561.165C277.294 561.295 277.196 561.392 277.076 561.412C276.956 561.434 276.85 561.373 276.806 561.257Z"
                fill="#D6E2ED"
              />
              <path
                d="M280.785 557.02C279.699 556.689 277.761 556.396 277.168 558.259C276.843 559.275 276.259 560.54 274.109 561.064C273.407 561.235 272.644 561.785 272.283 563.266C272.264 563.339 272.307 563.439 272.385 563.505C272.464 563.572 272.552 563.582 272.598 563.531C273.03 563.046 273.593 562.738 274.231 562.603C276.319 562.167 277.797 562.821 278.096 562.406C278.567 561.759 277.259 559.916 279.288 558.119C279.686 557.768 280.222 557.516 280.899 557.385C280.968 557.373 280.998 557.301 280.969 557.213C280.942 557.123 280.866 557.045 280.785 557.02Z"
                fill="#B2CEDE"
              />
              <path
                d="M443.725 454.114C443.419 453.779 442.704 453.177 441.4 452.99C439.561 452.725 439.236 450.201 438.838 449.719C438.44 449.237 439.264 446.625 440.264 445.949C441.265 445.273 443.729 445.147 444.497 446.682C445.049 447.785 445.378 449.195 445.306 450.429C445.233 451.697 444.623 452.946 444.046 454.071L443.897 454.176L443.725 454.114Z"
                fill="#B2CEDE"
              />
              <path
                d="M443.872 454.339C443.377 453.947 442.384 453.248 441.265 452.943C439.666 452.507 436.985 453.029 436.541 449.893C436.098 446.756 438.659 445.977 440.57 447.788C442.481 449.6 442.451 449.267 443.278 449.638C444.105 450.01 443.347 451.38 443.335 452.178C443.322 452.976 444.01 453.58 444.2 454.133C444.233 454.229 444.206 454.321 444.13 454.368C444.055 454.415 443.953 454.404 443.872 454.339Z"
                fill="#D6E2ED"
              />
              <path
                d="M439.812 454.884C439.976 454.115 440.447 452.844 441.775 453.107C442.498 453.251 443.46 453.321 444.498 452.193C444.837 451.825 445.426 451.548 446.444 451.824L446.555 451.967L446.499 452.104C446.061 452.204 445.686 452.441 445.391 452.783C444.426 453.902 444.329 455.016 443.977 455.06C443.426 455.127 442.748 453.718 440.98 454.346C440.634 454.469 440.301 454.71 439.995 455.076L439.867 455.061L439.812 454.884Z"
                fill="#B2CEDE"
              />
              <path
                d="M239.842 546.194C239.405 546.311 238.478 546.429 237.28 545.882C235.588 545.111 233.952 547.058 233.356 547.249C232.761 547.439 232.042 550.083 232.519 551.192C232.993 552.302 235 553.74 236.474 552.864C237.535 552.234 238.574 551.225 239.181 550.148C239.805 549.041 239.968 547.662 240.089 546.405L240.021 546.234L239.842 546.194Z"
                fill="#B2CEDE"
              />
              <path
                d="M240.088 546.083C239.458 546.146 238.245 546.198 237.139 545.849C235.558 545.351 233.586 543.462 231.518 545.862C229.448 548.261 231.181 550.299 233.767 549.81C236.355 549.318 236.151 549.581 237.046 549.716C237.942 549.852 238.046 548.29 238.466 547.612C238.887 546.932 239.794 546.797 240.253 546.434C240.331 546.372 240.358 546.28 240.32 546.199C240.284 546.119 240.191 546.073 240.088 546.083Z"
                fill="#B2CEDE"
              />
              <path
                d="M236.968 543.43C236.688 544.165 236.398 545.49 237.658 545.987C238.344 546.256 239.192 546.716 239.455 548.228C239.541 548.72 239.887 549.272 240.892 549.589L241.063 549.529L241.09 549.385C240.775 549.064 240.588 548.661 240.524 548.213C240.317 546.75 240.837 545.76 240.565 545.534C240.139 545.18 238.806 545.998 237.658 544.514C237.434 544.222 237.283 543.843 237.226 543.367L237.109 543.312L236.968 543.43Z"
                fill="#B2CEDE"
              />
              <path
                d="M397.125 430.499C396.281 430.091 394.662 429.023 393.519 426.551C391.905 423.057 386.703 423.905 385.511 423.4C384.318 422.896 379.623 426.075 378.872 428.46C378.121 430.847 379.329 435.811 382.828 436.426C385.348 436.871 388.341 436.687 390.748 435.819C393.219 434.921 395.34 432.971 397.23 431.161C397.33 431.064 397.371 430.943 397.347 430.803C397.328 430.667 397.25 430.556 397.125 430.499Z"
                fill="#D6E2ED"
              />
              <path
                d="M396.565 429.801C395.58 429.377 393.649 428.689 391.703 428.859C388.923 429.101 384.863 431.948 382.641 426.136C380.423 420.319 384.165 417.048 388.107 419.276C392.052 421.507 391.843 420.879 393.351 421.038C394.86 421.196 394.299 424.388 394.665 425.953C395.027 427.519 396.425 428.228 396.996 429.174C397.094 429.341 397.095 429.54 396.998 429.682C396.898 429.826 396.729 429.873 396.565 429.801Z"
                fill="#D6E2ED"
              />
              <path
                d="M396.226 421.478C394.797 422.254 392.55 423.943 393.862 426.422C394.573 427.775 395.281 429.643 393.656 432.37C393.126 433.257 392.927 434.592 394.078 436.447C394.133 436.541 394.279 436.599 394.425 436.586C394.571 436.571 394.672 436.491 394.667 436.394C394.603 435.465 394.85 434.578 395.355 433.79C397.006 431.218 399.161 430.361 399.037 429.636C398.845 428.506 395.649 427.992 395.847 424.115C395.889 423.352 396.169 422.549 396.715 421.725C396.772 421.644 396.73 421.539 396.612 421.482C396.493 421.418 396.336 421.418 396.226 421.478Z"
                fill="#B2CEDE"
              />
              <path
                d="M433.659 573.444L442.591 564.785C442.656 564.723 442.682 564.639 442.662 564.551C442.644 564.463 442.586 564.396 442.502 564.365C441.238 563.912 437.086 562.254 433.158 558.873C428.454 554.823 419.299 551.259 412.671 560.393C406.044 569.527 422.295 584.914 433.659 573.444ZM444.444 559.996C444.419 560.073 444.365 560.13 444.29 560.158C444.213 560.186 444.137 560.178 444.067 560.135C440.064 557.623 430.383 559.638 429.487 545.446C428.57 530.918 435.099 533.962 441.374 537.273C447.649 540.584 450.781 546.788 448.873 549.231C447.187 551.39 444.941 558.4 444.444 559.996ZM454.774 562.616C461.446 562.72 467.24 562.309 468.403 553.291C469.567 544.273 459.358 539.472 453.037 545.614C447.199 551.287 448.682 559.884 448.942 561.161C448.962 561.261 449.036 561.334 449.135 561.357L454.774 562.616ZM450.19 566.78C451.748 565.857 464.826 558.486 469.031 568.688C473.507 579.544 461.361 582.393 458.697 580.831C452.745 577.34 451.279 573.292 450.07 567.045C450.05 566.938 450.096 566.836 450.19 566.78ZM446.158 568.135C448.197 572.537 454.122 579.516 452.981 584.078C451.945 588.215 446.819 592.75 443.008 593.613C437.926 594.764 431.037 593.343 434.21 584.07C436.881 576.258 440.299 573.204 445.756 568.057L445.977 567.993C446.059 568.008 446.124 568.059 446.158 568.135Z"
                fill="#D6E2ED"
              />
              <path
                d="M446.448 564.529C447.066 564.304 447.75 564.623 447.976 565.241C448.201 565.861 447.882 566.545 447.264 566.77C446.645 566.995 445.96 566.676 445.735 566.057C445.51 565.438 445.829 564.754 446.448 564.529ZM447.62 567.404C447.967 567.278 448.35 567.459 448.476 567.804C448.602 568.152 448.424 568.535 448.077 568.661C447.73 568.788 447.346 568.609 447.22 568.261C447.094 567.916 447.273 567.531 447.62 567.404ZM443.006 566.735C443.354 566.609 443.738 566.787 443.864 567.134C443.99 567.481 443.811 567.865 443.463 567.992C443.118 568.117 442.734 567.939 442.607 567.592C442.481 567.245 442.661 566.861 443.006 566.735ZM441.864 561.192C442.211 561.065 442.594 561.244 442.72 561.591C442.846 561.938 442.669 562.321 442.321 562.448C441.974 562.574 441.59 562.395 441.464 562.048C441.338 561.701 441.516 561.318 441.864 561.192ZM443.942 562.933C444.289 562.807 444.673 562.985 444.799 563.332C444.925 563.68 444.746 564.063 444.399 564.189C444.053 564.315 443.669 564.137 443.542 563.789C443.416 563.443 443.595 563.059 443.942 562.933ZM449.163 563.093C449.51 562.966 449.894 563.145 450.02 563.492C450.146 563.839 449.968 564.222 449.62 564.349C449.273 564.475 448.89 564.296 448.764 563.949C448.637 563.602 448.816 563.219 449.163 563.093ZM445.903 559.907C446.522 559.682 447.206 560 447.431 560.619C447.656 561.238 447.337 561.923 446.719 562.148C446.1 562.373 445.416 562.053 445.191 561.435C444.966 560.815 445.285 560.132 445.903 559.907Z"
                fill="#A39885"
              />
              <g opacity="0.600006">
                <path
                  d="M653.228 442.981L648.802 440.52C648.707 440.467 648.598 440.472 648.508 440.534C647.614 441.152 642.861 444.679 643.137 449.816C643.441 455.486 648.825 457.767 653.361 454.746C657.897 451.725 657.903 446.668 653.228 442.981ZM643.259 444.621C640.675 450.928 636.921 451.192 631.088 451.83C625.256 452.469 619.503 446.7 621.565 444.663C623.626 442.626 628.144 434.999 632.815 436.446C636.885 437.708 643.757 438.19 645.455 438.293C645.547 438.298 645.625 438.344 645.673 438.422C645.723 438.501 645.73 438.59 645.695 438.676L643.259 444.621ZM645.899 434.912L646.068 434.775L646.087 434.558C644.668 430.23 643.444 421.604 639.103 419.625C635.227 417.859 628.729 418.635 626.784 423.852C624.244 430.667 632.03 436.259 637.33 436.115C641.759 435.995 644.966 435.178 645.899 434.912ZM649.443 433.727C648.674 431.805 644.691 420.978 650.513 416.337C656.914 411.231 661.686 413.823 661.277 418.659C660.868 423.495 662.305 425.29 662.102 427.356C661.962 428.771 660.407 429.108 658.53 429.59C655.354 430.404 652.661 432.244 649.839 433.864C649.766 433.905 649.688 433.913 649.61 433.885L649.443 433.727ZM651.025 436.182C651.029 436.093 651.07 436.019 651.143 435.968C651.215 435.916 651.299 435.903 651.384 435.929C654.074 436.742 655.534 433.978 665.681 433.891C676.234 433.8 678.69 438.449 675.444 442.317C672.198 446.186 669.035 445.886 661.084 444.982C656.64 444.476 650.799 440.938 651.025 436.182Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M646.594 437.867C646.327 437.643 646.292 437.244 646.517 436.976C646.741 436.708 647.14 436.674 647.407 436.898C647.675 437.123 647.71 437.521 647.486 437.789C647.261 438.057 646.862 438.092 646.594 437.867ZM647.137 434.806C646.936 434.637 646.909 434.338 647.078 434.137C647.246 433.936 647.546 433.91 647.747 434.079C647.947 434.247 647.974 434.546 647.805 434.747C647.636 434.948 647.337 434.974 647.137 434.806ZM649.323 439.476C649.123 439.308 649.096 439.009 649.264 438.808C649.433 438.607 649.733 438.581 649.933 438.749C650.134 438.918 650.161 439.218 649.992 439.418C649.823 439.619 649.524 439.645 649.323 439.476ZM649.544 436.472C649.343 436.303 649.317 436.004 649.486 435.803C649.654 435.602 649.953 435.575 650.155 435.744C650.356 435.913 650.381 436.212 650.213 436.413C650.044 436.614 649.745 436.64 649.544 436.472ZM645.853 436.3C645.652 436.131 645.627 435.832 645.795 435.631C645.964 435.43 646.263 435.403 646.464 435.572C646.665 435.741 646.691 436.04 646.522 436.241C646.354 436.442 646.055 436.468 645.853 436.3ZM647.199 439.231C646.999 439.062 646.972 438.763 647.141 438.562C647.309 438.361 647.609 438.335 647.809 438.504C648.01 438.672 648.037 438.972 647.868 439.173C647.7 439.374 647.4 439.399 647.199 439.231ZM648.678 438.197C648.41 437.972 648.376 437.573 648.6 437.305C648.825 437.038 649.223 437.003 649.492 437.227C649.759 437.452 649.794 437.851 649.57 438.119C649.345 438.386 648.946 438.421 648.678 438.197ZM647.835 436.248C647.568 436.024 647.532 435.625 647.757 435.357C647.982 435.089 648.381 435.054 648.649 435.279C648.917 435.504 648.951 435.903 648.727 436.17C648.502 436.438 648.103 436.473 647.835 436.248Z"
                  fill="#A39885"
                />
              </g>
              <g opacity="0.4">
                <path
                  opacity="0.199997"
                  d="M1116.08 475.169C1108.3 478.002 1109.93 489.45 1109.18 496.192C1109.16 496.347 1109.21 496.487 1109.32 496.605C1109.43 496.713 1109.58 496.766 1109.74 496.741C1111.1 496.551 1114.43 496.001 1117.72 494.802C1121.15 493.557 1124.53 491.609 1125.65 488.633C1127.52 483.648 1125.53 474.172 1119.24 474.548C1118.04 474.621 1117 474.835 1116.08 475.169ZM945.953 545.033C942.836 546.168 940.8 549.321 941.481 553.538C942.448 559.575 948.845 562.473 950.036 562.961C950.114 562.993 950.198 562.994 950.273 562.966C950.312 562.952 950.349 562.931 950.38 562.902L954.896 558.941C959.392 553.491 958.121 547.623 952.101 545.261C949.901 544.395 947.748 544.38 945.953 545.033ZM1106.05 494.096C1106.01 494.109 1105.98 494.127 1105.95 494.15C1105.77 494.281 1105.73 494.53 1105.86 494.706C1105.97 494.851 1106.16 494.899 1106.32 494.84C1106.35 494.827 1106.39 494.808 1106.42 494.785C1106.6 494.654 1106.63 494.409 1106.51 494.229C1106.39 494.087 1106.21 494.038 1106.05 494.096ZM1103.72 495.463C1103.66 495.485 1103.6 495.517 1103.54 495.557C1103.24 495.785 1103.17 496.217 1103.4 496.525C1103.59 496.777 1103.91 496.868 1104.19 496.766C1104.25 496.743 1104.31 496.712 1104.37 496.671C1104.67 496.443 1104.74 496.011 1104.51 495.704C1104.32 495.451 1104 495.361 1103.72 495.463ZM1105.97 496.038C1105.9 496.063 1105.84 496.097 1105.78 496.141C1105.42 496.403 1105.35 496.903 1105.61 497.257C1105.82 497.541 1106.2 497.643 1106.52 497.527C1106.59 497.501 1106.65 497.466 1106.71 497.419C1107.07 497.165 1107.15 496.664 1106.88 496.311C1106.67 496.019 1106.3 495.92 1105.97 496.038ZM1108.24 497.619C1108.21 497.631 1108.17 497.649 1108.14 497.672C1107.97 497.803 1107.93 498.058 1108.06 498.235C1108.16 498.379 1108.35 498.427 1108.52 498.369C1108.55 498.355 1108.59 498.337 1108.62 498.313C1108.8 498.182 1108.83 497.937 1108.7 497.76C1108.6 497.612 1108.41 497.559 1108.24 497.619ZM1106.36 498.431C1106.27 498.462 1106.19 498.505 1106.12 498.56C1105.68 498.885 1105.59 499.497 1105.91 499.931C1106.18 500.287 1106.64 500.413 1107.04 500.267C1107.12 500.236 1107.2 500.193 1107.28 500.138C1107.71 499.815 1107.8 499.2 1107.49 498.767C1107.22 498.411 1106.76 498.286 1106.36 498.431ZM1109.07 499.554C1108.96 499.596 1108.86 499.679 1108.8 499.793C1108.71 499.965 1108.72 500.153 1108.83 500.313C1111.31 503.873 1113.44 505.813 1118.2 507.735C1120.85 508.804 1123.28 508.737 1125.24 508.024C1129.06 506.634 1131.07 502.793 1129.31 500.143C1127.03 496.691 1125.58 494.27 1121.52 495.746C1120.87 495.984 1120.15 496.324 1119.34 496.778C1118.24 497.399 1117.16 497.882 1116.13 498.256C1113.13 499.348 1110.57 499.522 1109.24 499.524C1109.18 499.525 1109.12 499.535 1109.07 499.554ZM963.228 554.749C958.262 556.557 952.618 562.025 954.047 567.383C954.074 567.481 954.143 567.556 954.24 567.595C954.321 567.633 954.399 567.634 954.474 567.607C954.491 567.6 954.509 567.592 954.527 567.583C954.727 567.471 954.924 567.382 955.122 567.31C957.815 566.33 960.641 568.641 971.621 566.362C973.353 566.003 974.873 565.575 976.196 565.093C984.234 562.167 984.903 557.292 980.829 554.138C976.103 550.466 972.507 551.609 963.511 554.65C963.417 554.682 963.323 554.715 963.228 554.749ZM1187.44 474.14C1183.08 475.728 1183.95 481.735 1184.99 487.654C1186.6 496.757 1193.05 503.117 1196.84 501.737C1196.84 501.736 1196.84 501.735 1196.85 501.734C1196.85 501.732 1196.86 501.731 1196.86 501.729C1200.23 500.503 1209.81 500.505 1211.99 500.527C1212.03 500.528 1212.07 500.521 1212.1 500.508C1212.16 500.487 1212.21 500.448 1212.25 500.397C1212.32 500.316 1212.34 500.216 1212.31 500.111C1210.79 494.141 1217.15 482.92 1199.88 476.146C1193.68 473.714 1189.8 473.283 1187.44 474.14ZM949.096 564.616C949 564.651 948.912 564.713 948.844 564.799C948.653 565.051 948.698 565.401 948.942 565.594C949.104 565.716 949.305 565.742 949.479 565.679C949.577 565.643 949.666 565.579 949.735 565.488C949.928 565.243 949.884 564.894 949.639 564.701C949.476 564.577 949.272 564.552 949.096 564.616ZM951.499 563.8C951.403 563.835 951.315 563.896 951.247 563.983C951.057 564.235 951.101 564.584 951.346 564.777C951.507 564.9 951.708 564.925 951.882 564.862C951.98 564.826 952.069 564.763 952.138 564.672C952.331 564.427 952.287 564.077 952.042 563.884C951.879 563.761 951.675 563.736 951.499 563.8ZM951.155 565.385C951.026 565.433 950.908 565.516 950.818 565.634C950.57 565.957 950.625 566.427 950.951 566.683C951.167 566.847 951.442 566.881 951.678 566.795C951.805 566.749 951.92 566.668 952.009 566.555C952.262 566.222 952.2 565.754 951.874 565.499C951.664 565.334 951.391 565.3 951.155 565.385ZM948.818 566.292C948.691 566.338 948.576 566.419 948.487 566.533C948.234 566.866 948.289 567.336 948.622 567.588C948.832 567.753 949.102 567.789 949.335 567.704C949.464 567.657 949.581 567.574 949.67 567.456C949.925 567.13 949.868 566.653 949.545 566.405C949.328 566.241 949.053 566.206 948.818 566.292ZM948.272 568.356C948.176 568.391 948.089 568.452 948.02 568.538C947.827 568.783 947.874 569.14 948.119 569.333C948.279 569.452 948.482 569.475 948.657 569.411C948.754 569.376 948.842 569.315 948.911 569.228C949.104 568.983 949.06 568.633 948.815 568.44C948.652 568.317 948.448 568.292 948.272 568.356ZM950.669 567.859C950.539 567.906 950.42 567.989 950.33 568.105C950.074 568.43 950.137 568.898 950.462 569.153C950.679 569.317 950.954 569.352 951.189 569.266C951.316 569.22 951.432 569.139 951.521 569.026C951.774 568.693 951.711 568.225 951.386 567.97C951.176 567.805 950.904 567.773 950.669 567.859ZM952.508 567.229C952.411 567.264 952.323 567.326 952.255 567.412C952.071 567.662 952.115 568.012 952.36 568.205C952.517 568.329 952.719 568.354 952.893 568.291C952.991 568.255 953.079 568.192 953.145 568.102C953.339 567.857 953.294 567.508 953.05 567.314C952.891 567.189 952.686 567.164 952.508 567.229ZM950.133 569.768C950.037 569.803 949.949 569.865 949.882 569.954C949.695 570.197 949.74 570.546 949.985 570.739C950.143 570.865 950.345 570.89 950.521 570.827C950.617 570.792 950.704 570.73 950.772 570.644C950.965 570.399 950.919 570.042 950.674 569.849C950.513 569.73 950.309 569.704 950.133 569.768ZM1063.25 536.76C1059.22 538.227 1059.03 541.145 1056.9 546.248C1054.33 552.383 1052.56 560.019 1057.26 558.308C1058.36 557.906 1059.83 556.987 1061.72 555.41C1067.31 550.759 1068.95 548.983 1070.43 548.447C1071.58 548.029 1072.62 548.365 1075.36 548.678C1076.99 548.864 1078.75 548.514 1080.58 547.849C1085.54 546.043 1090.98 541.911 1095.49 539.904C1095.61 539.851 1095.69 539.732 1095.69 539.599C1095.69 539.458 1095.61 539.347 1095.48 539.294C1092.89 538.318 1083.88 535.281 1072.5 535.568C1068.07 535.678 1065.21 536.048 1063.25 536.76ZM1098.39 538.588C1098.17 538.667 1097.97 538.808 1097.82 539.008C1097.38 539.566 1097.48 540.375 1098.04 540.812C1098.4 541.091 1098.87 541.149 1099.27 541.004C1099.49 540.923 1099.69 540.781 1099.84 540.58C1100.28 540.022 1100.18 539.212 1099.62 538.776C1099.25 538.5 1098.79 538.442 1098.39 538.588ZM1192.98 504.451C1192.22 504.728 1191.46 505.063 1190.7 505.465C1180.55 510.865 1182.45 525.461 1194.1 527.614C1197.57 528.251 1200.25 528.079 1202.38 527.304C1207.42 525.47 1209.35 520.256 1211.13 514.398L1211.81 506.897C1211.82 506.76 1211.75 506.644 1211.64 506.578C1210.28 505.811 1201.64 501.298 1192.98 504.451ZM1214.89 497.515C1214.75 497.569 1214.61 497.664 1214.51 497.798C1214.21 498.182 1214.28 498.728 1214.65 499.024C1214.9 499.214 1215.22 499.253 1215.49 499.153C1215.64 499.099 1215.78 499.003 1215.88 498.867C1216.18 498.487 1216.1 497.94 1215.72 497.647C1215.48 497.455 1215.17 497.416 1214.89 497.515ZM1103.41 539.098C1103.19 539.178 1102.99 539.318 1102.84 539.515C1102.4 540.08 1102.5 540.882 1103.07 541.317C1103.43 541.599 1103.89 541.657 1104.29 541.511C1104.51 541.431 1104.71 541.291 1104.86 541.095C1105.3 540.53 1105.2 539.727 1104.64 539.291C1104.28 539.008 1103.81 538.951 1103.41 539.098ZM1097.45 542.683C1097.08 542.816 1096.75 543.05 1096.49 543.378C1095.77 544.314 1095.93 545.658 1096.87 546.381C1097.47 546.852 1098.25 546.947 1098.91 546.705C1099.28 546.571 1099.62 546.335 1099.87 546.003C1100.6 545.074 1100.43 543.723 1099.49 543C1098.89 542.533 1098.11 542.44 1097.45 542.683ZM1211.99 501.796C1211.72 501.893 1211.48 502.062 1211.29 502.3C1210.77 502.981 1210.89 503.958 1211.57 504.483C1212.01 504.824 1212.57 504.893 1213.06 504.715C1213.33 504.619 1213.57 504.449 1213.76 504.211C1214.28 503.529 1214.16 502.552 1213.48 502.027C1213.04 501.688 1212.47 501.619 1211.99 501.796ZM1216.23 500.788C1216.08 500.842 1215.94 500.937 1215.84 501.069C1215.54 501.452 1215.61 501.999 1215.99 502.292C1216.24 502.488 1216.55 502.526 1216.82 502.427C1216.97 502.372 1217.11 502.275 1217.22 502.138C1217.51 501.764 1217.44 501.211 1217.06 500.915C1216.82 500.725 1216.5 500.689 1216.23 500.788ZM1102.93 542.892C1102.57 543.026 1102.23 543.26 1101.98 543.591C1101.25 544.527 1101.43 545.869 1102.36 546.594C1102.96 547.061 1103.74 547.157 1104.4 546.914C1104.77 546.781 1105.1 546.547 1105.36 546.216C1106.09 545.277 1105.92 543.936 1104.98 543.213C1104.38 542.744 1103.6 542.648 1102.93 542.892ZM1221.32 501.145C1221.17 501.199 1221.03 501.294 1220.93 501.426C1220.64 501.807 1220.7 502.356 1221.08 502.649C1221.33 502.843 1221.64 502.881 1221.91 502.783C1222.06 502.728 1222.2 502.631 1222.31 502.495C1222.61 502.112 1222.54 501.573 1222.15 501.272C1221.91 501.081 1221.59 501.045 1221.32 501.145ZM1095.8 547.224C1095.79 547.228 1095.79 547.231 1095.78 547.236C1093.89 548.002 1084.31 551.888 1076.51 554.726C1075.53 555.082 1074.58 555.423 1073.67 555.738C1073.63 555.754 1073.58 555.77 1073.54 555.786C1064.7 559.002 1059.92 573.587 1067.22 586.8C1071.43 594.446 1079.62 596.987 1086.2 594.594C1091.04 592.833 1095 588.393 1095.85 581.345C1097.19 570.299 1099.57 558.233 1096.22 547.441C1096.19 547.35 1096.13 547.28 1096.04 547.238C1095.96 547.201 1095.89 547.194 1095.8 547.224ZM1217.52 504.313C1217.25 504.41 1217.01 504.581 1216.82 504.823C1216.29 505.5 1216.42 506.474 1217.09 507.001C1217.53 507.342 1218.1 507.413 1218.59 507.235C1218.85 507.139 1219.09 506.969 1219.28 506.729C1219.8 506.048 1219.68 505.071 1219 504.547C1218.56 504.206 1218 504.137 1217.52 504.313ZM1107.08 545.725C1106.85 545.806 1106.65 545.949 1106.5 546.15C1106.06 546.708 1106.16 547.517 1106.73 547.952C1107.09 548.229 1107.55 548.287 1107.95 548.141C1108.17 548.062 1108.37 547.921 1108.52 547.722C1108.96 547.165 1108.86 546.355 1108.3 545.918C1107.94 545.637 1107.48 545.58 1107.08 545.725ZM1214.34 507.337C1214.19 507.391 1214.06 507.486 1213.95 507.621C1213.66 508.002 1213.73 508.55 1214.11 508.844C1214.35 509.034 1214.67 509.073 1214.94 508.974C1215.09 508.92 1215.23 508.824 1215.33 508.69C1215.62 508.309 1215.56 507.76 1215.18 507.466C1214.93 507.277 1214.61 507.238 1214.34 507.337ZM1101.52 549.402C1101.3 549.483 1101.09 549.625 1100.94 549.826C1100.5 550.384 1100.61 551.193 1101.16 551.63C1101.53 551.906 1101.99 551.961 1102.39 551.816C1102.61 551.736 1102.81 551.596 1102.96 551.398C1103.4 550.841 1103.3 550.031 1102.74 549.594C1102.38 549.315 1101.91 549.257 1101.52 549.402ZM1220.31 507.141C1220.16 507.195 1220.03 507.291 1219.92 507.426C1219.63 507.807 1219.7 508.355 1220.08 508.649C1220.32 508.839 1220.64 508.877 1220.91 508.778C1221.06 508.724 1221.2 508.629 1221.3 508.494C1221.6 508.111 1221.53 507.564 1221.15 507.271C1220.9 507.08 1220.59 507.041 1220.31 507.141ZM1110 552.095C1109.93 552.121 1109.87 552.169 1109.83 552.238C1100.81 567.686 1093.53 573.353 1108.18 588.496C1113.44 593.921 1117.17 595.468 1119.68 594.557C1123.32 593.23 1124.35 586.689 1123.65 579.322C1122.24 564.472 1112.23 554.018 1110.35 552.167C1110.27 552.095 1110.18 552.063 1110.07 552.076C1110.05 552.08 1110.02 552.086 1110 552.095ZM991.513 602.668C987.544 604.112 988.333 609.575 989.283 614.957C990.746 623.244 996.611 629.031 1000.06 627.774C1000.07 627.774 1000.07 627.773 1000.07 627.772C1000.07 627.771 1000.08 627.769 1000.08 627.768C1003.15 626.652 1011.86 626.654 1013.84 626.672C1013.88 626.671 1013.92 626.665 1013.95 626.653C1014 626.635 1014.04 626.601 1014.08 626.552C1014.14 626.481 1014.16 626.389 1014.14 626.291C1012.75 620.863 1018.54 610.649 1002.83 604.494C997.188 602.282 993.656 601.889 991.513 602.668ZM1025.12 591.152C1013.12 595.52 1013.86 606.85 1016.67 613.505C1019.06 619.172 1019.43 624.472 1019.49 626.063C1019.49 626.17 1019.54 626.26 1019.63 626.309C1019.71 626.355 1019.79 626.367 1019.87 626.338C1019.89 626.332 1019.91 626.322 1019.93 626.311L1032.95 619.361C1050.04 610.682 1038.55 586.734 1025.82 590.91C1025.58 590.988 1025.35 591.069 1025.12 591.152ZM1016.48 623.93C1016.35 623.979 1016.22 624.065 1016.13 624.187C1015.86 624.532 1015.92 625.035 1016.27 625.3C1016.49 625.475 1016.78 625.51 1017.03 625.42C1017.16 625.37 1017.29 625.283 1017.38 625.161C1017.65 624.812 1017.59 624.32 1017.24 624.048C1017.02 623.876 1016.73 623.84 1016.48 623.93ZM1013.84 627.825C1013.6 627.913 1013.38 628.07 1013.21 628.29C1012.74 628.903 1012.84 629.794 1013.47 630.274C1013.86 630.581 1014.38 630.644 1014.82 630.483C1015.06 630.395 1015.28 630.241 1015.45 630.024C1015.93 629.403 1015.82 628.512 1015.2 628.041C1014.8 627.729 1014.29 627.664 1013.84 627.825ZM1017.7 626.911C1017.56 626.96 1017.44 627.045 1017.35 627.167C1017.07 627.515 1017.14 628.015 1017.49 628.279C1017.71 628.455 1018 628.49 1018.24 628.4C1018.38 628.35 1018.5 628.263 1018.6 628.14C1018.86 627.794 1018.8 627.293 1018.46 627.027C1018.23 626.856 1017.95 626.82 1017.7 626.911ZM1022.34 627.23C1022.2 627.28 1022.08 627.367 1021.98 627.49C1021.71 627.837 1021.78 628.337 1022.12 628.602C1022.35 628.777 1022.63 628.813 1022.88 628.724C1023.01 628.674 1023.14 628.586 1023.24 628.463C1023.5 628.118 1023.44 627.615 1023.1 627.351C1022.87 627.175 1022.58 627.14 1022.34 627.23ZM1018.88 630.118C1018.63 630.207 1018.41 630.362 1018.24 630.58C1017.76 631.196 1017.87 632.084 1018.49 632.566C1018.89 632.874 1019.4 632.937 1019.84 632.775C1020.09 632.688 1020.31 632.534 1020.48 632.317C1020.96 631.693 1020.84 630.805 1020.23 630.33C1019.83 630.019 1019.32 629.957 1018.88 630.118ZM1033.04 625.849C1029.6 627.101 1026.44 628.888 1022.47 631.075C1022.39 631.121 1022.34 631.207 1022.32 631.303C1022.31 631.4 1022.34 631.495 1022.42 631.56C1026.65 635.46 1032.39 644.688 1037.96 645.055C1039.56 645.159 1041.36 644.813 1043.14 644.164C1046.98 642.768 1050.74 639.97 1052.35 637.24C1055.49 631.918 1056.39 623.616 1044.76 623.845C1039.94 623.931 1036.36 624.64 1033.04 625.849ZM1015.98 632.867C1015.85 632.916 1015.73 633.002 1015.63 633.123C1015.36 633.472 1015.43 633.971 1015.77 634.236C1015.99 634.413 1016.28 634.449 1016.53 634.359C1016.66 634.309 1016.79 634.221 1016.89 634.096C1017.15 633.751 1017.09 633.251 1016.74 632.987C1016.52 632.813 1016.23 632.777 1015.98 632.867ZM1021.42 632.688C1021.28 632.738 1021.16 632.826 1021.06 632.95C1020.8 633.288 1020.85 633.791 1021.2 634.063C1021.43 634.234 1021.72 634.267 1021.97 634.176C1022.1 634.127 1022.23 634.041 1022.32 633.921C1022.59 633.576 1022.52 633.076 1022.17 632.804C1021.95 632.634 1021.67 632.599 1021.42 632.688ZM1019.53 635.565C1019.49 635.578 1019.46 635.597 1019.43 635.623C1017.82 637.047 1004.74 649.151 1014.74 657.607C1018.66 660.921 1022.17 661.292 1025 660.261C1029.86 658.494 1032.72 652.596 1032.22 650.334C1030.43 642.344 1026.39 639.222 1019.77 635.581C1019.69 635.541 1019.6 635.536 1019.53 635.565ZM975.777 697.14C972.394 698.371 968.906 701.951 960.491 708.533C945.201 720.505 959.199 731.186 975.411 735.097C981.3 736.518 985.737 736.264 989.248 734.986C995.402 732.746 998.708 727.36 1001.98 722.344C1004.88 717.915 1010.59 714.042 1015.03 711.503C1023.24 706.804 1020.98 706.125 1014.94 704.724C1005.43 702.529 995.822 701.606 986.504 698.467C981.24 696.695 978.544 696.133 975.777 697.14ZM1096.76 668.527C1090.19 670.92 1084.29 676.304 1086.55 682.791C1092.39 699.523 1111.58 690.644 1123.22 688.726C1123.28 688.717 1123.33 688.704 1123.37 688.687C1123.55 688.623 1123.69 688.502 1123.78 688.333C1123.9 688.114 1123.91 687.877 1123.81 687.647C1122.05 683.636 1114.61 668.057 1104.93 667.242C1102.47 667.033 1099.56 667.51 1096.76 668.527ZM1031.04 693.706C1030.51 693.899 1030.02 694.239 1029.65 694.717C1028.6 696.073 1028.86 698.024 1030.21 699.069C1031.08 699.75 1032.2 699.886 1033.17 699.533C1033.7 699.34 1034.18 699.001 1034.55 698.525C1035.61 697.17 1035.35 695.219 1034.01 694.171C1033.13 693.491 1032.01 693.354 1031.04 693.706ZM1022.81 699.492C1022.4 699.642 1022.03 699.904 1021.74 700.273C1020.93 701.325 1021.12 702.834 1022.17 703.648C1022.85 704.175 1023.72 704.282 1024.47 704.008C1024.88 703.859 1025.25 703.596 1025.54 703.227C1026.35 702.175 1026.16 700.666 1025.12 699.85C1024.44 699.324 1023.57 699.219 1022.81 699.492ZM1029.33 703.034C1028.8 703.227 1028.32 703.567 1027.95 704.045C1026.9 705.4 1027.14 707.347 1028.49 708.399C1029.37 709.074 1030.49 709.212 1031.46 708.859C1031.99 708.666 1032.47 708.326 1032.85 707.846C1033.9 706.498 1033.65 704.547 1032.29 703.502C1031.42 702.82 1030.3 702.681 1029.33 703.034ZM1023.99 709.535C1023.58 709.684 1023.21 709.948 1022.92 710.32C1022.11 711.372 1022.3 712.881 1023.34 713.697C1024.02 714.221 1024.89 714.328 1025.64 714.055C1026.05 713.905 1026.43 713.64 1026.72 713.266C1027.53 712.221 1027.34 710.705 1026.29 709.889C1025.62 709.368 1024.75 709.261 1023.99 709.535ZM1038.04 706.985C1037.51 707.178 1037.02 707.517 1036.65 707.996C1035.6 709.351 1035.85 711.298 1037.2 712.35C1038.08 713.029 1039.19 713.165 1040.16 712.813C1040.69 712.62 1041.18 712.278 1041.55 711.796C1042.61 710.442 1042.35 708.497 1041.01 707.45C1040.13 706.77 1039.01 706.632 1038.04 706.985ZM1029.98 714.051C1029.81 714.113 1029.65 714.209 1029.5 714.338C1022.62 720.498 1015.18 727.427 1011.35 735.899C1007.63 744.125 1006.18 754.614 1007.05 763.593C1008.27 776.085 1025.42 781.682 1034.02 779.699C1034.43 779.603 1034.85 779.476 1035.28 779.319C1043.79 776.224 1055.02 761.827 1053.64 757.701C1052.19 753.369 1056.58 735.295 1044.73 728.659C1036.32 723.951 1033.02 717.977 1031.81 714.885C1031.63 714.436 1031.27 714.124 1030.79 714.01C1030.51 713.942 1030.23 713.958 1029.98 714.051ZM1040.56 715.65C1040.14 715.8 1039.77 716.066 1039.48 716.439C1038.66 717.484 1038.86 718.993 1039.91 719.806C1040.58 720.334 1041.45 720.443 1042.21 720.17C1042.61 720.021 1042.99 719.757 1043.28 719.386C1044.09 718.334 1043.9 716.825 1042.85 716.009C1042.17 715.484 1041.31 715.378 1040.56 715.65ZM1126.05 688.57C1125.94 688.608 1125.85 688.675 1125.77 688.77C1125.56 689.037 1125.61 689.429 1125.88 689.643C1126.06 689.78 1126.28 689.806 1126.47 689.736C1126.58 689.697 1126.68 689.63 1126.75 689.535C1126.96 689.258 1126.91 688.87 1126.64 688.662C1126.47 688.526 1126.24 688.499 1126.05 688.57ZM1128.48 689.671C1128.22 689.766 1127.98 689.932 1127.8 690.167C1127.29 690.828 1127.4 691.79 1128.07 692.303C1128.5 692.635 1129.05 692.701 1129.53 692.528C1129.79 692.433 1130.03 692.266 1130.21 692.032C1130.72 691.371 1130.6 690.411 1129.94 689.896C1129.51 689.564 1128.96 689.498 1128.48 689.671ZM1124.93 691.695C1124.72 691.772 1124.53 691.909 1124.38 692.103C1123.96 692.638 1124.06 693.415 1124.59 693.835C1124.94 694.105 1125.39 694.16 1125.78 694.02C1125.98 693.943 1126.18 693.809 1126.33 693.62C1126.74 693.077 1126.64 692.299 1126.11 691.88C1125.76 691.611 1125.31 691.556 1124.93 691.695ZM1121.69 693.353C1121.59 693.392 1121.49 693.46 1121.42 693.553C1121.21 693.821 1121.26 694.217 1121.53 694.425C1121.71 694.56 1121.93 694.587 1122.12 694.518C1122.23 694.479 1122.32 694.409 1122.4 694.31C1122.61 694.042 1122.56 693.654 1122.29 693.444C1122.12 693.307 1121.89 693.282 1121.69 693.353ZM1124.95 695.564C1124.76 695.631 1124.6 695.749 1124.47 695.916C1124.1 696.39 1124.19 697.064 1124.65 697.427C1124.96 697.663 1125.35 697.711 1125.68 697.589C1125.87 697.521 1126.04 697.402 1126.17 697.232C1126.53 696.768 1126.44 696.094 1125.98 695.724C1125.67 695.491 1125.28 695.442 1124.95 695.564ZM1265.24 424.151C1265.42 423.356 1265.66 422.211 1266.36 420.984C1266.71 420.377 1267.2 419.892 1267.8 419.572C1267.2 421.127 1266.3 422.67 1265.24 424.151ZM1296.89 397.419C1296.77 397.454 1296.65 397.483 1296.52 397.503C1296.94 397.344 1297.21 397.104 1297.38 396.825C1298.11 396.61 1298.84 396.437 1299.56 396.314C1298.83 396.588 1298.13 396.975 1297.49 397.227C1297.37 397.249 1297.25 397.281 1297.13 397.324C1297.07 397.345 1297.02 397.369 1296.96 397.395L1296.89 397.419ZM1071.88 389.257C1071.77 388.724 1071.65 388.194 1071.53 387.657C1071.88 388.262 1071.93 388.799 1071.88 389.257ZM720 432.84C731.866 466.447 764.359 490.801 796.13 504.411C800.458 506.258 804.8 508.076 809.144 509.877C845.197 524.794 883.034 538.771 913.761 563.503C919.285 567.698 924.611 572.107 929.789 576.678C929.292 577.365 928.862 578.103 928.525 578.866C925.709 580.1 922.804 581.28 919.838 582.359C911.982 585.218 903.694 587.379 895.459 588.018C895.642 587.403 894.405 586.15 895.721 584.425C895.986 584.079 896.381 583.794 896.901 583.58L896.929 583.429L896.75 583.303C896.294 583.255 895.676 583.249 895.141 583.444C894.593 583.644 894.133 584.054 894.031 584.849C894.028 584.725 894.022 584.595 894.026 584.469L894.036 584.407C894.068 584.221 894.076 584.035 894.061 583.858C894.295 581.92 895.471 579.332 892.295 577.796C891.152 577.242 890.188 577.175 889.466 577.438C888.469 577.801 887.933 578.793 888.021 580C887.713 580.054 887.417 580.128 887.156 580.223C886.895 580.318 886.667 580.434 886.493 580.572C885.361 581.458 884.332 584.2 885.782 585.625C886.834 586.646 888.303 587.532 889.724 587.896C890.266 588.039 890.833 588.09 891.398 588.092L891.315 588.205C887.049 588.263 882.817 587.867 878.696 586.908C869.499 584.739 860.113 588.487 848.164 584.395C843.964 582.967 839.593 581.367 835.286 580.285C837.32 583.956 844.055 585.318 847.828 585.847C850.887 586.262 853.931 586.866 856.953 587.544C862.789 588.81 871.424 592.354 877.429 590.592C877.71 590.59 878.063 590.578 878.381 590.562C894.614 589.646 912.253 590.562 927.845 585.079C928.072 585.976 928.457 586.875 929.02 587.758C931.851 592.175 937.31 592.627 941.466 591.114C942.362 590.788 943.197 590.371 943.933 589.882C953.699 599.479 963.006 609.551 972.195 619.756C977.903 626.103 983.313 632.634 988.592 639.219C987.802 644.467 990.954 650.09 997.572 651.312C997.81 651.35 998.04 651.391 998.261 651.427C1001.69 655.786 1005.11 660.123 1008.58 664.419C1007.68 664.474 1006.82 664.473 1006.02 664.371C1004.97 664.241 1003.9 664.408 1002.85 664.792C998.489 666.377 994.297 671.679 991.687 675.205C988.455 679.587 985.277 692.974 1000.15 696.507C1006.77 698.08 1009.59 698.009 1011.32 697.382C1012.11 697.092 1012.67 696.683 1013.27 696.261C1013.86 695.839 1014.49 695.404 1015.42 695.066C1016.06 694.833 1016.84 694.646 1017.86 694.541L1030.05 692.395C1030.08 692.391 1030.11 692.385 1030.13 692.376C1030.23 692.341 1030.3 692.267 1030.35 692.172C1030.4 692.045 1030.39 691.914 1030.32 691.807C1029.82 691.026 1028.87 689.363 1028.16 687.004C1032.89 691.977 1037.85 696.754 1043.11 701.27C1042.96 701.763 1043.09 702.288 1043.46 702.668C1046.11 705.376 1050.85 710.92 1053.12 717.839C1056.36 727.733 1053.78 746.043 1073.93 744.616C1076.84 744.412 1079.42 743.866 1081.66 743.05C1088.46 740.574 1092.2 735.617 1092.86 730.216C1110.77 736.698 1129.7 740.294 1148.76 742.032C1179.43 745.574 1207.27 758.779 1229.86 779.742C1246.66 795.476 1260.11 814.242 1271.7 834.069L1287.57 828.293C1275.01 805.92 1259.6 785.119 1240.15 768.246C1230.32 759.819 1219.66 752.758 1208.33 747.125C1180.35 722.069 1175.91 713.201 1177.51 704.61C1178.35 705.206 1179.37 705.998 1180.33 707.17C1181.01 707.996 1181.4 708.973 1181.45 710.036C1181.46 710.15 1181.58 710.223 1181.75 710.219C1181.81 710.217 1181.87 710.206 1181.92 710.186C1182.02 710.152 1182.09 710.093 1182.13 710.023C1182.76 708.662 1182.88 707.589 1182.71 706.737C1183.72 707.267 1184.76 707.693 1185.84 707.955C1188.68 708.633 1192.09 708.457 1194.89 707.629C1194.98 707.602 1195.07 707.573 1195.16 707.541C1198.81 706.21 1199.48 700.635 1198.35 698.085C1197.99 697.278 1197.18 696.425 1196.21 695.66C1198.4 692.134 1196.75 688.008 1190.73 687.792C1189.38 687.744 1188.28 687.914 1187.37 688.245C1183.55 689.636 1183.1 693.884 1181.97 696.812C1181.79 697.11 1181.63 697.443 1181.51 697.802L1181.47 697.924C1181.35 698.153 1181.23 698.371 1181.1 698.584C1181.63 697.166 1181.28 696.064 1180.58 695.217C1182.99 688.48 1185.42 679.496 1182.92 663.801C1182.06 658.371 1180.98 652.424 1178.99 647.299C1178.36 652.715 1179.67 659.059 1181.48 664.166C1191.62 692.885 1151.4 696.822 1195.85 741.598C1179.96 735.394 1158.56 713.946 1153.78 695.409C1159.29 691.499 1158.35 682.063 1152.34 679.017C1152.3 675.632 1152.39 672.251 1152.6 668.879C1155.55 662.419 1158.26 655.86 1161.46 649.512C1163.88 644.682 1169.46 633.63 1174.62 631.363C1178.02 629.867 1181.4 628.306 1184.79 626.763C1194.33 622.376 1202.06 614.985 1210.41 608.78C1214.16 605.988 1218.08 602.448 1220.48 598.401C1216.84 601.482 1213.37 604.886 1209.89 608.154C1203.63 614.016 1195.92 617.835 1188.55 622.121C1188.44 622.028 1188.33 621.952 1188.21 621.885C1188.7 621.552 1189.13 621.176 1189.52 620.739C1190.52 619.575 1191.28 617.929 1191.57 616.417C1191.99 614.314 1189.45 612.553 1187.95 612.461C1187.6 612.436 1187.17 612.525 1186.73 612.687C1186.19 612.883 1185.62 613.187 1185.12 613.524C1184 612.757 1182.94 612.609 1182.14 612.898C1181.15 613.258 1180.57 614.293 1180.77 615.663C1181.17 618.369 1180.86 618.116 1180.62 618.998C1180.51 619.414 1180.88 619.728 1181.39 619.99C1180.94 620.17 1180.54 620.458 1180.24 620.715C1180.19 620.761 1180.15 620.849 1180.16 620.928L1180.28 621.043C1180.86 620.913 1181.38 620.927 1181.81 621.076C1184.04 621.802 1183.64 623.718 1184.23 624.066C1184.31 624.122 1184.43 624.112 1184.57 624.06C1184.76 623.989 1185.01 623.843 1185.33 623.676C1185.64 623.509 1186.03 623.317 1186.49 623.151C1186.69 623.075 1186.92 623.005 1187.15 622.945C1186.03 623.62 1184.92 624.298 1183.83 625.011C1180.73 627.01 1177.5 628.8 1174.14 630.321C1167.08 633.549 1156.82 652.943 1153.48 659.601C1154.39 652.639 1155.86 645.726 1157.94 638.904C1163.8 620.113 1173.72 603.043 1184.53 586.705C1185.79 586.287 1187.04 585.851 1188.29 585.397C1196.77 582.31 1204.99 578.388 1212.72 573.778C1219.2 569.89 1225.66 565.378 1230.97 559.857C1231.81 560.614 1233.05 561.699 1234.09 563.424C1234.63 564.34 1234.89 565.361 1234.78 566.421C1234.77 566.532 1234.88 566.625 1235.05 566.645C1235.14 566.654 1235.22 566.643 1235.3 566.617C1235.36 566.592 1235.42 566.553 1235.45 566.501C1236.28 565.252 1236.55 564.199 1236.5 563.336C1237.42 564.007 1238.39 564.583 1239.43 564.988C1242.14 566.069 1245.54 566.384 1248.43 565.964C1248.75 565.919 1249.05 565.843 1249.33 565.739C1252.67 564.523 1253.93 559.552 1253.23 557.023C1252.98 556.165 1252.31 555.206 1251.45 554.306C1254.14 551.143 1253.09 546.822 1247.16 545.739C1245.42 545.423 1244.04 545.54 1242.93 545.945C1239.63 547.145 1238.62 550.873 1237.2 553.401C1236.97 553.676 1236.77 553.983 1236.59 554.329L1236.54 554.442C1236.39 554.646 1236.23 554.843 1236.07 555.042C1236.48 554.312 1236.61 553.627 1236.54 553.012C1236.81 552.604 1237.08 552.192 1237.34 551.782C1238.75 549.731 1240.22 547.717 1241.74 545.735L1249.97 534.508C1252.82 530.62 1258.51 522.283 1263.34 520.524C1263.45 520.484 1263.56 520.447 1263.67 520.414C1263.68 520.412 1263.68 520.411 1263.68 520.409C1265.42 519.777 1271.44 514.187 1272.87 512.795C1275.84 509.893 1280.62 505.931 1281.64 501.679C1278.9 505.483 1275.52 508.823 1272.18 512.083C1271.14 513.109 1264.47 519.392 1263.49 519.88C1263.25 519.938 1263.01 520.011 1262.77 520.098C1261.9 520.415 1261.08 520.906 1260.33 521.424C1259 522.322 1257.78 523.348 1256.6 524.425C1247.95 532.219 1241.94 541.101 1236.23 551.099C1236.14 551.244 1236.06 551.382 1235.98 551.521C1235.36 550.56 1234.33 549.827 1233.53 549.355C1233.42 549.295 1233.27 549.281 1233.14 549.329C1233.12 549.334 1233.11 549.34 1233.09 549.347C1232.95 549.415 1232.9 549.525 1232.96 549.627C1233.56 550.581 1233.85 551.504 1233.87 552.371C1233.97 556.806 1230.3 557.277 1230.03 558.561C1230.01 558.702 1230.05 558.844 1230.16 559.004C1219.64 569.734 1202.6 576.951 1189.25 581.811C1188.6 582.048 1187.96 582.278 1187.33 582.503C1197.26 567.691 1207.66 552.665 1216.73 536.976C1219.54 538.275 1222.08 538.239 1224.26 537.446C1229.6 535.503 1232.74 529.023 1232.19 526.539C1231.21 522.168 1229.62 519.124 1227.38 516.676C1227.8 515.766 1228.22 514.85 1228.63 513.928C1231.77 517.41 1235.16 520.513 1238.5 520.729C1240.26 520.844 1242.24 520.464 1244.2 519.751C1248.41 518.217 1252.55 515.143 1254.32 512.146C1257.77 506.295 1258.75 497.172 1245.97 497.413C1241.37 497.502 1237.79 498.106 1234.53 499.133C1235.66 495.882 1236.7 492.596 1237.61 489.264C1242.85 484.258 1243.42 477.263 1241.31 471.45C1241.41 470.835 1241.49 470.216 1241.57 469.606C1242.11 465.321 1242.41 461.09 1242.51 456.891C1247.54 448.789 1252.14 440.009 1258.9 433.27C1262.79 429.422 1268.17 423.575 1269.56 417.844C1271.56 409.545 1268.42 411.163 1275.88 407.966C1281.57 405.528 1287.39 401.185 1293.11 398.481C1293.15 398.946 1293.17 399.504 1293.08 400.129C1293 400.654 1292.78 401.135 1292.39 401.508L1292.43 401.685L1292.63 401.753C1292.7 401.731 1292.77 401.707 1292.84 401.682C1293.44 401.466 1293.81 401.173 1294.04 400.866C1294.18 401.413 1294.39 401.945 1294.66 402.437C1295.36 403.717 1296.58 404.926 1297.84 405.691C1298.55 406.126 1299.38 406.093 1300.15 405.813C1301.25 405.416 1302.21 404.519 1302.55 403.753C1302.73 403.338 1302.77 402.749 1302.73 402.125C1302.92 402.09 1303.1 402.04 1303.27 401.978C1304.94 401.371 1305.57 399.527 1303.79 397.433C1303.16 396.682 1302.53 396.282 1301.9 396.102C1302.33 396.098 1302.74 396.113 1303.15 396.154C1307.04 396.518 1309.55 395.881 1311.86 395.04C1312.38 394.849 1312.9 394.648 1313.42 394.446C1313.95 394.237 1314.49 394.027 1315.04 393.824C1316.4 393.33 1317.87 392.886 1319.68 392.64C1322.49 392.257 1325.43 391.791 1328.18 391.123C1325.56 390.234 1322.05 390.997 1319.49 391.845C1314.72 393.44 1309.72 393.887 1304.72 393.99C1302.9 394.012 1300.43 394.628 1297.61 395.569C1297.58 395.175 1297.47 394.793 1297.35 394.485L1297.19 394.346L1297.05 394.414C1296.97 394.972 1296.79 395.421 1296.52 395.767C1296.44 395.863 1296.37 395.949 1296.29 396.035C1296.1 396.103 1295.9 396.172 1295.71 396.243C1295.18 396.436 1294.64 396.641 1294.09 396.851C1293.71 396.839 1293.4 396.799 1293.18 396.875C1293.14 396.892 1293.1 396.914 1293.06 396.943C1292.98 397.007 1292.96 397.131 1292.96 397.297C1285.75 400.172 1277.56 404.167 1272.47 406.022C1272.31 406.079 1272.15 406.134 1272 406.187C1274.15 399.075 1276.22 391.884 1278.99 384.991C1279.76 383.291 1290.44 371.53 1289.69 367.075C1288.97 369.688 1285.74 374.187 1284.15 376.458C1283.33 377.649 1278.92 383.88 1278.47 384.734C1275.06 392.298 1270.8 399.498 1269.42 407.809C1268.99 410.473 1268.66 413.154 1268.6 415.858C1268.58 416.93 1268.35 418.018 1267.97 419.11L1267.82 419.026C1267.11 418.968 1266.54 419.043 1266.08 419.194C1266.17 418.397 1266.18 417.603 1266.07 416.821C1265.78 414.732 1264.77 412.461 1263.47 410.789C1262.21 409.156 1259.81 409.174 1257.99 409.837C1257.22 410.119 1256.55 410.519 1256.11 410.958C1255.35 411.725 1254.85 413.354 1254.65 414.846C1254.41 414.907 1254.19 414.977 1253.97 415.055C1250.56 416.299 1250.22 419.511 1252.94 421.26C1256.09 423.295 1255.55 423.384 1256.25 424.424C1256.56 424.892 1257.16 424.818 1257.84 424.568C1257.88 424.554 1257.92 424.539 1257.97 424.523C1257.74 425.151 1257.68 425.83 1257.68 426.363C1257.67 426.465 1257.73 426.584 1257.83 426.641C1257.89 426.684 1257.95 426.696 1257.99 426.68C1258.01 426.671 1258.04 426.653 1258.05 426.627C1258.44 425.903 1258.92 425.396 1259.46 425.075C1259.75 424.904 1260.03 424.774 1260.29 424.678C1262.25 423.964 1263.54 425.131 1264.37 425.289C1262.29 427.934 1259.79 430.304 1257.77 432.029C1251.66 437.254 1246.84 444.083 1242.54 451.015C1242.2 428.915 1236.87 407.767 1232.74 386.026C1232.91 385.497 1233.13 384.926 1233.44 384.339C1233.86 383.565 1234.48 382.95 1235.26 382.573C1235.35 382.534 1235.37 382.41 1235.31 382.29C1235.25 382.161 1235.13 382.07 1235.03 382.066C1234.22 382.028 1233.57 382.128 1233.06 382.317C1232.79 382.415 1232.55 382.538 1232.35 382.677C1232.43 381.742 1232.42 380.806 1232.27 379.899C1232.05 378.591 1231.58 377.233 1230.94 375.961C1230.47 373.092 1230.04 370.209 1229.65 367.311C1225.77 334.602 1246.54 309.917 1244.87 279.828C1241.68 300.804 1231.67 320.008 1228.72 340.972C1227.51 349.77 1227.13 358.646 1227.91 367.501C1228.1 369.171 1228.29 370.845 1228.48 372.512C1227.01 371.383 1224.82 371.489 1223.07 372.128C1222.1 372.48 1221.26 372.993 1220.74 373.551C1220.24 374.083 1219.85 374.973 1219.58 375.968C1218.7 375.825 1217.88 375.892 1217.17 376.151C1215.13 376.891 1214.04 379.204 1215.36 382.655C1217.41 388.072 1221.82 386.526 1225.02 386.424C1225.31 386.468 1225.62 386.482 1225.94 386.456L1226.05 386.448C1226.26 386.464 1226.46 386.491 1226.66 386.517C1226.3 386.532 1225.98 386.594 1225.7 386.696C1223.97 387.324 1223.72 389.433 1223.74 390.747C1223.74 390.863 1223.81 390.987 1223.92 391.055C1223.98 391.104 1224.04 391.118 1224.09 391.1C1224.12 391.089 1224.15 391.066 1224.17 391.031C1224.59 390.205 1225.12 389.605 1225.72 389.218C1226.09 388.986 1226.44 388.815 1226.78 388.693C1228.36 388.117 1229.58 388.647 1230.48 389.024C1233.5 413.722 1236.39 438.283 1235.55 463.295C1232.57 460.99 1228.91 459.989 1225.15 461.222C1224.89 461.309 1224.63 461.399 1224.38 461.491C1211.19 466.29 1212 478.743 1215.1 486.061C1217.73 492.289 1218.13 498.107 1218.19 499.856C1218.2 499.97 1218.25 500.075 1218.35 500.128C1218.44 500.181 1218.54 500.19 1218.63 500.157C1218.64 500.151 1218.66 500.145 1218.67 500.137L1231.81 493.122C1231.14 495.825 1230.38 498.483 1229.54 501.107C1227.02 502.292 1224.45 503.726 1221.48 505.373C1221.38 505.425 1221.33 505.51 1221.31 505.617C1221.3 505.729 1221.33 505.824 1221.41 505.903C1222.81 507.188 1224.36 509.001 1226 510.92C1225.56 512.021 1225.11 513.107 1224.64 514.192C1222.88 512.83 1220.84 511.604 1218.5 510.327C1218.41 510.277 1218.32 510.272 1218.23 510.304C1218.19 510.317 1218.16 510.337 1218.12 510.364C1216.35 511.932 1201.99 525.236 1212.98 534.528C1213.28 534.776 1213.57 535.01 1213.86 535.23C1204.26 551.508 1192.57 566.845 1181.2 582.31C1158.99 612.558 1143.29 640.09 1143.26 678.327C1141.01 667.356 1140.94 656.032 1143.22 644.777C1147.04 627.94 1148.39 610.46 1144.67 593.479C1142.09 581.771 1137.3 571.477 1131.58 561.688C1135.57 555.217 1134.07 547.503 1122.4 536.815C1117.6 532.421 1114.07 530.806 1111.48 530.603C1109.8 527.942 1108.15 525.253 1106.56 522.506C1105.6 520.83 1104.64 519.16 1103.69 517.48C1105.05 517.871 1106.54 517.849 1107.86 517.367C1109.55 516.753 1110.97 515.394 1111.5 513.191C1113.09 506.63 1107.99 502.838 1106.52 501.902C1106.38 501.819 1106.22 501.806 1106.08 501.858C1106 501.887 1105.92 501.937 1105.87 502.006C1103.94 504.319 1100.69 507.248 1099.68 510.264C1098.77 508.57 1097.87 506.871 1096.98 505.166C1099.73 503.599 1102.54 500.882 1104.34 499.462C1104.46 499.377 1104.52 499.255 1104.53 499.112C1104.54 498.965 1104.5 498.841 1104.4 498.735C1102.99 497.222 1097.8 492.131 1093.16 493.406C1093.8 492.697 1094.42 491.956 1095.01 491.202C1097.49 492.71 1100.41 493.506 1103.18 494.552C1103.29 494.591 1103.41 494.591 1103.52 494.551C1103.55 494.542 1103.57 494.53 1103.6 494.516C1103.74 494.441 1103.82 494.327 1103.85 494.176C1104.25 492.103 1105.37 484.964 1102.68 480.859C1102.36 480.369 1101.99 479.89 1101.57 479.437C1103.69 474.376 1105.39 469.074 1107.31 464.112C1107.38 463.937 1107.45 463.745 1107.5 463.586C1109.61 460.51 1109.19 454.979 1109.55 451.443C1109.72 449.618 1109.93 447.787 1110.27 445.98C1110.66 443.751 1111.13 439.693 1109.43 437.867C1109.24 440.503 1109.34 443.266 1109.38 445.903C1109.5 453.405 1105.65 458.027 1105.19 463.621C1104.75 468.723 1102.91 473.649 1100.32 478.247C1097.62 475.987 1093.98 474.588 1091.6 475.454C1090.52 475.847 1089.7 476.705 1089.34 478.161C1088.19 482.942 1089.47 486.058 1092.47 489.18C1091.78 489.976 1091.09 490.751 1090.4 491.503C1081.82 471.97 1078.7 456.788 1076.87 439.592L1076.91 439.576C1076.92 439.574 1076.92 439.574 1076.92 439.572C1077.49 439.366 1077.3 437.472 1078.54 435.279C1078.93 434.606 1079.47 434.082 1080.18 433.774C1080.25 433.74 1080.27 433.633 1080.23 433.526C1080.18 433.408 1080.08 433.33 1079.99 433.32C1079.29 433.27 1078.72 433.345 1078.26 433.495C1078.35 432.698 1078.35 431.898 1078.25 431.123C1077.96 429.024 1076.94 426.762 1075.64 425.091L1075.57 424.987C1075.2 420.31 1074.85 415.395 1074.44 410.153C1074.22 407.358 1073.99 404.574 1073.74 401.789C1073.43 398.355 1072.96 394.856 1072.3 391.35C1072.85 391.432 1073.64 391.55 1074.51 391.974C1074.99 392.205 1075.38 392.562 1075.63 393.037C1075.65 393.079 1075.7 393.096 1075.77 393.073C1075.78 393.069 1075.79 393.064 1075.8 393.057C1075.88 393.021 1075.93 392.952 1075.93 392.893C1075.93 392.137 1075.75 391.621 1075.49 391.275C1076.06 391.299 1076.63 391.266 1077.18 391.158C1077.54 391.084 1077.89 390.981 1078.25 390.851C1079.34 390.455 1080.4 389.819 1081.23 389.086C1082.75 387.735 1081.86 384.944 1080.78 384.008C1080.44 383.716 1079.89 383.502 1079.28 383.358C1079.52 381.366 1078.02 379.876 1075.43 380.822C1075.33 380.858 1075.22 380.898 1075.12 380.942C1071.87 382.315 1072.91 384.962 1073.05 386.906C1073.03 387.087 1073.03 387.27 1073.05 387.462L1073.06 387.526C1073.05 387.652 1073.04 387.781 1073.03 387.902C1072.94 386.729 1072.04 386.348 1071.21 386.245C1067.45 370.564 1059.91 355.273 1047.29 345.593C1054.94 354.725 1060.91 364.754 1064.84 376.027C1068.23 385.786 1070.9 399.758 1072.38 410.355C1072.93 414.822 1073.29 419.319 1073.56 423.825C1072.45 423.591 1071.21 423.758 1070.16 424.139C1069.39 424.421 1068.72 424.82 1068.29 425.26C1067.53 426.02 1067.02 427.655 1066.83 429.14C1066.59 429.201 1066.37 429.27 1066.16 429.346C1062.74 430.593 1062.4 433.811 1065.12 435.561C1068.26 437.589 1067.73 437.676 1068.43 438.726C1068.74 439.193 1069.34 439.12 1070.02 438.87C1070.06 438.856 1070.1 438.84 1070.14 438.825C1069.92 439.453 1069.86 440.132 1069.85 440.658C1069.85 440.766 1069.91 440.878 1070.01 440.942C1070.06 440.98 1070.12 440.991 1070.16 440.975C1070.19 440.966 1070.21 440.948 1070.22 440.922C1070.62 440.205 1071.1 439.69 1071.64 439.369C1071.92 439.198 1072.2 439.069 1072.46 438.973C1073.12 438.734 1073.7 438.708 1074.22 438.787C1074.77 453.067 1075.44 467.339 1079.29 481.115C1082.67 493.584 1087.78 505.415 1094.51 516.36C1089.89 516.162 1084.17 518.46 1077.48 519.31C1075.71 519.532 1074.12 519.925 1072.72 520.435C1065.1 523.209 1062.96 529.454 1066.33 530.703C1070.33 532.179 1084.18 528.835 1091.43 530.126C1096.86 531.096 1099.53 534.552 1100.54 536.231C1100.61 536.356 1100.74 536.414 1100.88 536.388C1100.9 536.384 1100.92 536.379 1100.93 536.373C1101.05 536.332 1101.13 536.232 1101.14 536.111C1101.5 533.622 1102.18 530.731 1102.46 527.928C1103.73 529.594 1105 531.252 1106.28 532.921C1105.27 534.225 1104.94 535.585 1104.94 535.593C1108.38 542.89 1109.62 541.93 1116.39 547.184C1122.26 551.735 1120.38 569.53 1125.74 567.579C1126.33 567.365 1127.01 566.914 1127.79 566.183C1128.26 565.745 1128.7 565.311 1129.12 564.857C1134.44 573.932 1138.63 583.587 1140.64 594.298C1143.62 610.667 1141.38 627.366 1137.02 643.277C1135.62 648.813 1134.73 654.386 1134.36 659.963C1131.48 655.721 1126.64 653.883 1123.12 655.167C1122.71 655.316 1122.31 655.508 1121.94 655.743C1120.02 653.551 1118.11 651.372 1116.27 649.185C1111.53 643.598 1104.71 640.764 1099 636.395C1096.44 634.435 1093.11 632.526 1089.92 631.889C1092.46 633.959 1095.62 635.665 1098.53 637.139C1103.26 639.556 1106.84 643.503 1110.65 647.151C1110.15 646.893 1109.12 646.62 1108.07 645.765C1107.63 645.408 1107.32 644.947 1107.18 644.401C1107.17 644.339 1107.09 644.317 1107.01 644.339C1106.99 644.341 1106.98 644.345 1106.96 644.351C1106.9 644.375 1106.84 644.425 1106.83 644.476C1106.71 644.987 1106.69 645.402 1106.74 645.749C1106.18 645.589 1105.62 645.485 1105.04 645.469C1103.93 645.432 1102.72 645.66 1101.62 646.061C1101.18 646.219 1100.77 646.403 1100.38 646.609C1098.49 647.614 1098.74 650.689 1099.62 651.923C1100.07 652.562 1101.18 653.122 1102.23 653.439C1102.44 655.8 1103.97 656.825 1105.43 656.291C1105.85 656.139 1106.26 655.859 1106.64 655.448C1107.89 654.075 1108.29 653.828 1108.69 653.685C1108.75 653.663 1108.81 653.644 1108.87 653.623C1108.92 653.607 1108.97 653.59 1109.03 653.569C1109.12 653.538 1109.21 653.501 1109.31 653.453C1109.71 653.274 1109.71 652.793 1109.59 652.23C1110.02 652.465 1110.5 652.588 1110.89 652.665L1111.1 652.587L1111.11 652.424C1110.65 652.061 1110.34 651.652 1110.17 651.221C1109.33 649.037 1111.07 648.137 1110.96 647.454L1110.96 647.447C1112.18 648.606 1113.43 649.727 1114.75 650.758C1116.12 651.808 1117.41 652.941 1118.65 654.134C1119.45 654.915 1120.21 655.716 1120.96 656.526C1120.84 656.642 1120.73 656.757 1120.62 656.888C1115.74 662.561 1112.47 665.945 1119.82 673.25C1125.26 678.663 1127.43 684.543 1128.2 687.214C1128.28 687.501 1128.49 687.705 1128.79 687.764C1128.93 687.794 1129.08 687.784 1129.21 687.736C1129.34 687.69 1129.45 687.608 1129.55 687.496C1131.99 684.52 1133.69 681.932 1134.86 678.781L1135.14 679.388C1135.38 680.994 1135.66 682.597 1135.99 684.189C1134.16 686.624 1133.26 689.128 1132.9 690.286C1132.79 690.667 1132.98 691.064 1133.34 691.226C1134.89 691.913 1136.63 692.835 1138.47 693.734C1139.28 696.266 1140.2 698.773 1141.23 701.256C1141.58 702.084 1141.94 702.899 1142.32 703.701C1138.83 700.025 1133.2 696.776 1130.17 694.579C1129.99 694.446 1129.78 694.397 1129.57 694.443C1129.52 694.451 1129.48 694.462 1129.44 694.476C1129.27 694.536 1129.15 694.649 1129.05 694.805C1127.19 697.873 1120.62 709.893 1127.6 715.995C1130.73 718.736 1134.83 718.912 1138.3 717.647C1141.65 716.428 1144.42 713.873 1145.19 710.988C1145.33 710.49 1145.38 709.986 1145.36 709.488C1150.47 718.247 1157.19 725.811 1164.43 733.04C1159.53 732.245 1154.58 731.679 1149.58 731.348C1135.42 730.679 1121.22 729.017 1107.43 725.788C1108.65 725.597 1109.76 725.314 1110.8 724.938C1114.77 723.493 1117.47 720.692 1119.82 716.65C1123.03 711.16 1122.77 704.66 1123.3 698.4C1123.32 698.162 1123.24 697.95 1123.08 697.783C1122.91 697.613 1122.7 697.532 1122.46 697.553C1120.47 697.723 1115.59 698.28 1110.95 699.973C1107.92 701.075 1104.98 702.659 1103.01 704.931C1098.61 709.981 1096.51 719.401 1099.55 723.745C1096.68 722.935 1093.85 722.046 1091.04 721.084C1089.93 718.998 1088.32 717.023 1086.22 715.288C1074.11 705.254 1076.24 704.985 1073.64 700.075C1072.45 697.833 1070.01 698.051 1067.23 699.062C1065.86 699.564 1064.4 700.26 1062.96 700.947C1061.52 701.631 1060.11 702.311 1058.84 702.775C1058.34 702.956 1057.86 703.105 1057.41 703.208C1057 703.308 1056.59 703.366 1056.18 703.404C1052.34 700.682 1048.67 697.774 1045.14 694.729C1045.84 694.964 1046.6 695.279 1047.41 695.682C1050.65 697.279 1053.16 697.46 1055.35 696.665C1059.08 695.307 1061.85 691.107 1065.61 686.249C1071.59 678.549 1066.47 680.195 1063.51 664.598C1060.55 649.004 1047.98 654.474 1042.11 655.848C1041.82 655.916 1041.53 656.003 1041.24 656.106C1035.85 658.068 1032.29 666 1032.5 669.056C1032.73 672.273 1031.04 679.617 1036.24 685.093C1037.19 686.085 1037.76 687.141 1038.04 688.193C1034.38 684.631 1030.88 680.913 1027.49 677.069C1028.18 670.763 1029.79 664.453 1025.15 663.041C1022.59 662.253 1019.39 662.655 1016.15 663.235C1012.9 659.001 1009.74 654.677 1006.63 650.309C1010.11 648.221 1011.63 643.986 1013.05 639.296L1013.68 632.466C1013.69 632.345 1013.63 632.232 1013.53 632.178C1012.29 631.476 1004.43 627.37 996.547 630.239C995.855 630.491 995.163 630.796 994.475 631.163C994.209 631.301 993.957 631.451 993.706 631.608C989.425 625.324 985.154 619.044 980.797 612.895C975.661 605.676 970.143 598.803 964.248 592.283C965.472 592.371 966.541 592.229 967.437 591.903C970.155 590.914 971.282 588.231 970.336 585.133C968.649 579.632 969.869 577.186 969.113 574.835C968.598 573.236 966.701 573.229 964.409 573.141C960.518 572.996 956.936 571.533 953.254 570.364C953.181 570.344 953.105 570.347 953.036 570.372C953.018 570.378 953 570.386 952.983 570.396C952.896 570.452 952.849 570.528 952.827 570.627C952.618 571.858 952.022 575.996 952.537 580.262C951.175 578.963 949.794 577.679 948.393 576.411C948.514 574.208 948.556 572.132 948.726 570.5C948.736 570.413 948.711 570.322 948.652 570.252C948.594 570.182 948.514 570.145 948.42 570.138C947.534 570.078 944.982 569.985 941.474 570.389C940.817 569.839 940.16 569.289 939.491 568.752C942.785 567.553 945.926 566.642 947.058 566.33C947.067 566.327 947.076 566.324 947.084 566.321C947.177 566.287 947.249 566.219 947.283 566.123C947.312 566.021 947.307 565.915 947.24 565.823L942.924 559.535C938.346 552.868 933.925 553.505 926.995 554.233C926.148 554.321 925.324 554.52 924.538 554.806C923.727 555.102 922.954 555.489 922.233 555.941C921.551 555.483 920.862 555.028 920.173 554.572C909.928 547.833 911.244 547.911 900.065 543.015L891.16 533.18C888.929 531.25 886.812 529.337 884.773 527.388C885.578 526.894 886.628 526.246 887.995 525.748C888.325 525.628 888.673 525.517 889.041 525.418C890.118 525.135 891.213 525.177 892.234 525.586C892.271 525.599 892.311 525.597 892.35 525.583C892.422 525.556 892.494 525.486 892.542 525.382C892.607 525.217 892.597 525.03 892.513 524.936C891.85 524.164 891.206 523.65 890.592 523.334C891.496 522.622 892.322 521.832 893.007 520.951C894.862 518.54 896.157 515.227 896.566 512.22C897.139 508.04 891.975 504.877 889.001 504.855C888.45 504.854 887.819 504.995 887.157 505.236C885.962 505.671 884.667 506.431 883.564 507.265C881.386 505.96 879.386 505.742 877.879 506.29C875.835 507.033 874.702 509.189 875.27 511.962C876.093 515.933 875.937 516.646 875.654 517.513C874.686 516.312 873.738 515.079 872.804 513.79C870.106 511.125 867.827 507.991 866.183 504.569C863.061 498.161 856.331 494.347 853.695 487.63C852.593 484.808 850.719 481.236 848.39 479.242C848.485 482.331 850.514 486.013 852.414 488.379C856.907 493.988 857.841 501.806 863.252 506.766C866.083 509.341 868.617 512.215 871.088 515.146C872.458 517.381 873.697 519.621 874.942 521.81L874.812 521.933C874.709 522.036 874.649 522.216 874.681 522.371C874.705 522.528 874.803 522.617 874.914 522.577C875.058 522.541 875.186 522.502 875.326 522.477C878.451 527.936 881.713 533.062 887.307 537.066C862.128 526.092 835.353 518.291 810.559 506.687C794.36 498.816 773.405 487.26 759.547 476.76C743.552 464.611 730.619 449.827 720 432.84Z"
                  fill="white"
                />
                <path
                  d="M1210.86 708.086C1205.75 698.12 1199.95 688.708 1191.33 681.287C1186.39 677.087 1181.04 673.571 1175.36 670.772C1168.98 665.104 1163.18 658.731 1159.35 651.036C1158.71 649.736 1158.13 648.405 1157.64 647.041C1155.61 641.459 1151.87 636.465 1150.89 630.517C1150.46 627.801 1149.91 624.825 1148.9 622.26C1148.59 624.976 1149.26 628.147 1150.17 630.703C1152.21 636.409 1152.73 642.613 1155.99 647.849C1160.2 654.564 1164.1 661.861 1169.1 668.027C1161.76 665.19 1153.96 663.485 1145.9 662.981C1132.02 662.38 1118.04 659.874 1105.68 653.264C1085.43 642.314 1074.08 622.067 1061.15 603.983C1052.87 592.437 1042.59 582.625 1030.68 574.89C1013.9 563.834 993.759 559.495 975.687 551.12C967.561 547.209 957.042 541.462 950.081 536.231C942.049 530.177 935.545 522.799 930.191 514.312C936.199 531.121 952.517 543.254 968.458 550.008C970.629 550.926 972.806 551.827 974.987 552.721C999.988 562.962 1015.66 568.348 1036.14 586.481C1028.18 590.161 1018.62 593.145 1009.96 591.166C1005.36 590.096 1000.66 591.989 994.671 589.967C992.564 589.257 990.37 588.465 988.213 587.933C989.239 589.768 992.613 590.437 994.502 590.692C996.039 590.896 997.562 591.193 999.076 591.525C1002 592.146 1006.33 593.905 1009.34 593.013C1009.48 593.013 1009.66 593.005 1009.81 592.996C1019.29 592.425 1029.73 593.099 1038.37 588.485C1044.87 594.445 1050.91 600.885 1056.86 607.437C1072.33 624.502 1083.44 644.336 1103.98 656.287C1116.64 663.65 1131.01 667.07 1145.51 668.334C1155.13 669.408 1164.19 672.378 1172.42 677.011C1141.73 667.185 1115.6 672.691 1085.61 682.717C1052.34 693.877 1019.16 706.369 983.689 697.69C982.723 697.448 981.759 697.201 980.798 696.943C952.802 689.676 927.468 676.661 901.238 664.867C894.336 661.961 887.118 659.975 879.749 658.681C862.171 655.649 844.18 658.735 826.53 655.891C850.239 664.981 875.397 654.673 900.639 666.211C922.541 676.602 941.82 690.448 964.474 698.117C957.805 699.777 951.084 701.884 945.318 705.44C941.278 707.943 934.383 711.406 929.553 709.968C927.373 709.318 925.131 708.895 922.883 708.551C915.862 707.514 908.991 709.079 902.044 709.868C901.243 710.011 895.106 711.936 893.938 712.295C891.707 712.978 887.263 714.415 884.985 714.314C888.368 716.068 900.555 710.533 902.115 710.356C908.355 709.902 914.659 710.097 920.918 710.204C916.474 716.078 904.62 727.597 902.709 733.309C901.338 737.297 899.689 741.19 897.183 744.612C895.844 746.445 894.329 749.061 894.361 751.398C895.609 749.362 896.741 747.12 897.77 744.963C900.126 740.029 903.398 739.143 904.848 732.612C906.478 725.326 915.9 720.049 921.348 713.779C925.838 708.612 923.725 710.719 930.906 711.245C935.858 711.607 941.935 708.795 946.023 706.672C953.172 702.984 961.402 701.549 969.195 699.608C972.589 700.602 976.063 701.45 979.639 702.118C1015.22 708.829 1050.48 697.371 1084.18 687.691C1075.17 699.449 1061.4 715.716 1046.4 718.829C1036.9 720.835 1028.23 723.369 1019.75 728.299C1018.58 728.969 1017.44 729.687 1016.38 730.52C1015.61 731.124 1014.84 731.808 1014.33 732.66C1013.68 733.324 1006.92 737.053 1005.83 737.627C1002.36 739.462 998.806 741.313 995.054 742.53C998.728 742.805 1003.13 740.001 1006.22 738.362C1007.71 737.57 1013.77 734.166 1014.71 732.944C1017.16 729.392 1025.6 726.891 1029.54 725.579L1040.68 721.869C1042.65 721.163 1044.65 720.499 1046.66 719.897C1055.73 717.596 1063.7 711.899 1070.64 705.811C1077.18 700.055 1083.14 693.563 1088.28 686.523C1104.17 682.056 1120.42 678.494 1137.01 678.629C1143.01 678.722 1148.94 679.327 1154.76 680.391C1148.56 681.358 1130.36 684.59 1125.94 689.429C1123.86 691.726 1121.59 693.858 1119.19 695.823C1112.45 701.343 1106.64 708.114 1098.96 712.396C1095.44 714.348 1091.81 716.248 1088.4 718.379C1092.27 717.501 1096.12 715.258 1099.32 712.974C1106.45 707.874 1114.37 703.575 1120.35 697.047C1122.46 694.727 1124.58 692.418 1126.66 690.069C1129.81 686.521 1140.11 684.895 1144.61 684.193C1150.53 683.259 1156.49 682.779 1162.43 682.07C1168.28 683.561 1174.01 685.506 1179.6 687.849C1194.81 694.216 1208.66 719.835 1209.63 735.509C1185.16 688.308 1171.64 719.558 1151.21 704.024C1147.58 701.26 1142.83 698.576 1138.32 697.692C1141.92 700.608 1146.41 703.004 1150.55 705.088C1186.98 723.54 1185.07 689.146 1210.85 746.945C1212.46 757.474 1215.37 767.851 1219.6 777.906C1229.28 800.552 1244.35 820.331 1261.63 837.734L1275.93 832.531C1258.43 814.766 1242.2 795.276 1231.47 772.614C1220.48 749.086 1217.05 723.356 1222.11 697.827C1227.45 673.933 1229.27 649.147 1223.89 625.091C1215.16 586.082 1189 558.172 1169.49 524.685C1162 511.821 1154.74 498.853 1148.48 485.403C1160.27 473.895 1164.5 456.805 1170.23 441.895C1170.32 441.649 1170.43 441.367 1170.5 441.143C1173.46 436.775 1172.84 428.937 1173.33 423.925C1173.56 421.328 1173.86 418.734 1174.32 416.166C1174.87 413.006 1175.51 407.255 1173.09 404.676C1172.84 408.405 1173 412.328 1173.07 416.068C1173.27 426.706 1167.84 433.271 1167.22 441.207C1166 456.094 1156.35 469.918 1146.4 480.817C1143.86 475.085 1141.5 469.257 1139.41 463.308C1127.48 432.287 1126.01 398.332 1123.33 365.569C1123.01 361.617 1122.67 357.667 1122.3 353.72C1119.56 324.719 1108.4 292.38 1084.49 274.202C1095.38 287.102 1103.91 301.283 1109.54 317.243C1114.39 331.066 1118.26 350.857 1120.41 365.878C1123.33 388.763 1122.69 412.252 1125.01 435.277C1122.46 427.329 1116.81 422.678 1111.6 416.615C1109.89 413.886 1108.23 411.112 1106.9 408.173C1104.31 402.556 1098.28 399.794 1094.94 394.74C1093.53 392.612 1091.1 390.032 1088.65 389.163C1089.64 391.546 1092.02 393.967 1094.01 395.581C1098.72 399.421 1100.04 405.805 1104.38 409.96C1106.7 412.161 1108.63 414.794 1110.07 417.646C1114.69 423.959 1117.84 430.191 1120.9 437.373L1126.5 447.05C1127.55 457.274 1127.82 456.198 1130.59 466.157C1136.99 489.182 1147.45 510.678 1161.77 529.812C1184.2 559.74 1210.91 588.234 1218.18 626.279C1222.5 649.468 1219.42 673.159 1213.32 695.74C1212.3 699.84 1211.48 703.96 1210.86 708.086Z"
                  fill="#765E44"
                />
                <path
                  d="M1212.98 596.059C1210.56 596.427 1207.22 596.203 1205.41 592.895C1202.36 587.311 1196.03 586.775 1193.51 585.765C1190.98 584.754 1183.05 585.713 1180.44 590.069C1177.82 594.425 1170.2 603.102 1181.94 609.494C1193.69 615.887 1191.06 619.569 1198.78 616.761C1206.49 613.952 1212.24 612.723 1211.03 604.584C1210.33 599.918 1211.73 597.763 1213.22 596.647C1213.34 596.555 1213.39 596.397 1213.33 596.256C1213.27 596.116 1213.13 596.036 1212.98 596.059ZM1217.73 580.583L1212.86 589.818C1212.81 589.919 1212.72 589.981 1212.61 589.992C1212.49 590.004 1212.39 589.961 1212.32 589.874C1211.44 588.811 1208.67 585.869 1203.93 584.468C1198.08 582.738 1190.5 583.114 1190.57 578.321C1190.64 573.529 1195.72 567.824 1196.57 563.313C1197.43 558.802 1204.61 556.076 1208.95 554.607C1213.3 553.139 1224.86 554.038 1223.86 566.886C1222.86 579.734 1220.14 575.05 1217.73 580.583ZM1232.06 582.683C1235.24 579.773 1239.82 576.19 1244.12 575.008C1251.77 572.907 1260.16 570.989 1261.2 556.974C1262.23 542.958 1257.27 528.973 1243.73 538.16C1230.19 547.347 1228.8 546.034 1228.95 556.436C1229.07 564.717 1227.33 572.668 1226.65 580.866C1226.22 586.07 1226.18 588.061 1232.06 582.683ZM1230.46 597.015C1232.62 598.78 1236.57 602.971 1238.18 610.928C1240.44 622.15 1256.08 623.277 1259.18 625.557C1262.29 627.837 1278.07 621.866 1281.88 615.478C1285.69 609.09 1285.62 593.888 1275.91 589.694C1268.93 586.68 1260.14 585.146 1252.58 586.013C1244.8 586.906 1237.33 591.087 1230.61 595.022C1230.26 595.229 1230.05 595.568 1230.01 595.978C1229.98 596.388 1230.14 596.755 1230.46 597.015ZM1217.65 603.218C1219.14 606.036 1222.37 611.273 1227.34 614.873C1234.44 620.017 1249.79 622.67 1243.46 638.469C1237.13 654.268 1221.69 653.069 1216.76 640.771C1211.83 628.472 1211.07 630.115 1207.8 626.758C1204.53 623.401 1212.23 618.326 1214.49 614.548C1216.75 610.77 1214.84 606.572 1215.38 603.572C1215.47 603.052 1215.87 602.666 1216.39 602.584C1216.91 602.502 1217.41 602.75 1217.65 603.218Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1222.75 591.122C1224.11 590.629 1225.61 591.328 1226.1 592.684C1226.6 594.04 1225.9 595.539 1224.54 596.033C1223.19 596.526 1221.69 595.827 1221.19 594.471C1220.7 593.115 1221.4 591.615 1222.75 591.122ZM1221.33 585.172C1222.38 584.79 1223.54 585.332 1223.92 586.383C1224.31 587.435 1223.76 588.598 1222.71 588.981C1221.66 589.363 1220.5 588.821 1220.12 587.769C1219.73 586.718 1220.27 585.555 1221.33 585.172ZM1229.08 588.705C1230.13 588.323 1231.3 588.865 1231.68 589.916C1232.06 590.968 1231.52 592.131 1230.47 592.513C1229.42 592.896 1228.25 592.354 1227.87 591.303C1227.49 590.251 1228.03 589.088 1229.08 588.705ZM1229.72 603.566C1230.77 603.183 1231.94 603.725 1232.32 604.778C1232.7 605.829 1232.16 606.992 1231.11 607.375C1230.06 607.758 1228.89 607.215 1228.51 606.164C1228.13 605.112 1228.67 603.949 1229.72 603.566ZM1223.68 599.127C1225.04 598.633 1226.54 599.332 1227.03 600.688C1227.52 602.044 1226.82 603.543 1225.47 604.037C1224.11 604.53 1222.61 603.831 1222.12 602.475C1221.63 601.119 1222.33 599.62 1223.68 599.127ZM1214.83 590.09C1216.19 589.597 1217.69 590.296 1218.18 591.652C1218.67 593.007 1217.97 594.507 1216.62 595C1215.26 595.494 1213.76 594.795 1213.27 593.439C1212.78 592.083 1213.48 590.584 1214.83 590.09Z"
                  fill="#A39885"
                />
                <path
                  d="M1067.77 609.499C1067.77 609.499 1057.34 608.786 1064.26 623.829C1071.17 638.873 1078.45 640.158 1086.43 635.718C1094.41 631.278 1076.5 628.202 1074.12 621.678C1071.65 614.892 1072.74 614.137 1067.77 609.499ZM1079.68 618.112C1079.64 618.033 1079.64 617.948 1079.68 617.869C1079.72 617.789 1079.78 617.736 1079.87 617.717C1094.59 614.457 1101.01 610.077 1109.38 625.734C1116.75 639.514 1107.7 639.93 1098.04 635.78C1086.49 630.82 1080.68 620.098 1079.68 618.112ZM1079.47 605.15C1080.71 603.67 1087.63 595.381 1091.99 589.609C1096.78 583.251 1109.8 583.123 1118.57 592.425C1127.34 601.726 1120.67 616.665 1106.82 613.998C1097.61 612.226 1087.32 611.029 1079.52 605.557L1079.41 605.366C1079.4 605.285 1079.42 605.212 1079.47 605.15ZM1073.18 602.865C1073.06 600.535 1072.95 592.532 1076.11 583.473C1079.87 572.687 1081.8 574.291 1088.69 573.703C1095.59 573.114 1104.02 574.084 1094.81 579.934C1085.6 585.785 1086.92 583.957 1085.89 589.137C1084.89 594.181 1077.46 598.784 1073.67 603.035C1073.59 603.121 1073.48 603.151 1073.37 603.113C1073.26 603.075 1073.19 602.98 1073.18 602.865ZM1069.42 606.132C1069.5 606.222 1069.51 606.347 1069.45 606.452C1069.4 606.557 1069.28 606.611 1069.17 606.591C1064.13 605.727 1056.75 605.802 1055.03 600.466C1053.37 595.338 1058.45 590.413 1061.78 583.276C1065.87 574.493 1073.64 573.682 1073.8 577.272C1073.95 580.862 1067.7 591.102 1066.87 597.257C1066.25 601.868 1068.33 604.9 1069.42 606.132Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1076.2 604.732C1075.26 605.073 1074.78 606.107 1075.12 607.043C1075.46 607.979 1076.49 608.462 1077.43 608.121C1078.37 607.781 1078.85 606.745 1078.51 605.809C1078.17 604.874 1077.13 604.391 1076.2 604.732ZM1074.95 609.189C1074.02 609.53 1073.53 610.565 1073.87 611.501C1074.21 612.436 1075.25 612.92 1076.19 612.579C1077.12 612.238 1077.6 611.203 1077.26 610.267C1076.92 609.331 1075.89 608.849 1074.95 609.189ZM1072.35 604.668C1071.78 604.872 1071.5 605.493 1071.7 606.055C1071.9 606.616 1072.52 606.906 1073.09 606.701C1073.65 606.497 1073.94 605.876 1073.73 605.315C1073.53 604.753 1072.91 604.463 1072.35 604.668ZM1080.22 609.959C1079.66 610.163 1079.37 610.783 1079.57 611.345C1079.78 611.906 1080.4 612.196 1080.96 611.992C1081.52 611.787 1081.81 611.166 1081.61 610.605C1081.4 610.043 1080.78 609.754 1080.22 609.959ZM1071.46 608.828C1070.9 609.032 1070.61 609.653 1070.82 610.215C1071.02 610.777 1071.64 611.065 1072.2 610.861C1072.76 610.657 1073.05 610.036 1072.85 609.475C1072.64 608.913 1072.02 608.624 1071.46 608.828ZM1075.84 613.472C1075.28 613.677 1074.99 614.298 1075.19 614.86C1075.4 615.421 1076.02 615.71 1076.58 615.506C1077.14 615.302 1077.43 614.681 1077.23 614.12C1077.02 613.558 1076.4 613.268 1075.84 613.472Z"
                  fill="#A39885"
                />
                <path
                  d="M1000.21 701.138L1010.03 691.62C1010.1 691.551 1010.13 691.459 1010.11 691.362C1010.09 691.266 1010.02 691.192 1009.93 691.16C1008.54 690.66 1003.98 688.839 999.659 685.122C994.489 680.67 984.426 676.752 977.141 686.792C969.856 696.833 987.719 713.746 1000.21 701.138ZM1012.06 686.356C1012.04 686.441 1011.98 686.503 1011.89 686.534C1011.81 686.565 1011.73 686.556 1011.65 686.509C1007.25 683.748 996.609 685.962 995.625 670.364C994.617 654.395 1001.79 657.741 1008.69 661.38C1015.59 665.019 1019.03 671.839 1016.93 674.523C1015.08 676.897 1012.61 684.602 1012.06 686.356ZM1023.42 689.236C1030.75 689.35 1037.12 688.898 1038.4 678.986C1039.68 669.074 1028.46 663.797 1021.51 670.547C1015.09 676.784 1016.72 686.233 1017.01 687.636C1017.03 687.746 1017.11 687.827 1017.22 687.852L1023.42 689.236ZM1018.38 693.814C1020.09 692.798 1034.47 684.697 1039.09 695.911C1044.01 707.843 1030.66 710.975 1027.73 709.258C1021.19 705.422 1019.58 700.971 1018.25 694.105C1018.23 693.988 1018.28 693.875 1018.38 693.814ZM1013.95 695.302C1016.19 700.14 1022.7 707.812 1021.45 712.827C1020.31 717.374 1014.67 722.359 1010.49 723.307C1004.9 724.573 997.328 723.01 1000.81 712.817C1003.75 704.231 1007.51 700.874 1013.51 695.217C1013.57 695.153 1013.66 695.129 1013.75 695.146C1013.84 695.163 1013.91 695.218 1013.95 695.302Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1014.27 691.339C1014.95 691.091 1015.7 691.442 1015.95 692.122C1016.2 692.802 1015.84 693.554 1015.16 693.802C1014.48 694.049 1013.73 693.698 1013.48 693.019C1013.24 692.339 1013.59 691.586 1014.27 691.339ZM1015.56 694.5C1015.94 694.361 1016.36 694.559 1016.5 694.94C1016.64 695.321 1016.44 695.743 1016.06 695.881C1015.68 696.02 1015.26 695.824 1015.12 695.442C1014.98 695.061 1015.17 694.639 1015.56 694.5ZM1010.49 693.764C1010.87 693.625 1011.29 693.822 1011.43 694.203C1011.57 694.585 1011.37 695.006 1010.99 695.145C1010.61 695.284 1010.19 695.088 1010.05 694.706C1009.91 694.325 1010.1 693.903 1010.49 693.764ZM1009.23 687.67C1009.61 687.531 1010.03 687.728 1010.17 688.11C1010.31 688.491 1010.11 688.912 1009.73 689.051C1009.35 689.19 1008.93 688.994 1008.79 688.612C1008.65 688.231 1008.85 687.809 1009.23 687.67ZM1011.51 689.585C1011.89 689.446 1012.32 689.642 1012.46 690.024C1012.59 690.405 1012.4 690.827 1012.02 690.966C1011.63 691.105 1011.21 690.908 1011.07 690.526C1010.94 690.145 1011.13 689.723 1011.51 689.585ZM1017.25 689.76C1017.63 689.621 1018.06 689.818 1018.19 690.199C1018.33 690.581 1018.14 691.002 1017.75 691.141C1017.37 691.279 1016.95 691.083 1016.81 690.702C1016.67 690.321 1016.87 689.898 1017.25 689.76ZM1013.67 686.258C1014.35 686.01 1015.1 686.361 1015.35 687.041C1015.6 687.722 1015.25 688.473 1014.57 688.721C1013.89 688.968 1013.13 688.618 1012.89 687.938C1012.64 687.258 1012.99 686.506 1013.67 686.258Z"
                  fill="#A39885"
                />
                <path
                  d="M1125.15 495.142L1129.5 492.539C1129.59 492.483 1129.64 492.386 1129.63 492.278C1129.54 491.194 1128.86 485.315 1124.28 482.985C1119.22 480.414 1114.55 483.936 1114.9 489.375C1115.24 494.813 1119.62 497.347 1125.15 495.142ZM1128.72 485.688C1124.55 480.297 1126.19 476.914 1128.56 471.544C1130.92 466.173 1138.79 464.076 1139.53 466.88C1140.26 469.684 1144.61 477.41 1141.02 480.731C1137.89 483.625 1134.04 489.336 1133.1 490.754C1133.05 490.832 1132.97 490.876 1132.88 490.879C1132.78 490.882 1132.7 490.844 1132.65 490.771L1128.72 485.688ZM1135.8 492.829L1135.84 493.044L1136.02 493.169C1140.47 494.104 1148.56 497.357 1152.44 494.587C1155.91 492.114 1158.48 486.098 1154.94 481.805C1150.31 476.198 1141.57 480.145 1139.05 484.807C1136.94 488.702 1136.04 491.888 1135.8 492.829ZM1135.06 496.491C1137.11 496.786 1148.47 498.75 1149.58 506.113C1150.8 514.209 1146.17 517.046 1142.19 514.274C1138.21 511.501 1135.93 511.849 1134.25 510.64C1133.09 509.811 1133.58 508.296 1134.1 506.429C1134.98 503.272 1134.73 500.02 1134.74 496.765C1134.74 496.682 1134.77 496.611 1134.84 496.556L1135.06 496.491ZM1132.14 496.634C1132.22 496.681 1132.26 496.754 1132.27 496.843C1132.28 496.931 1132.25 497.01 1132.18 497.071C1130.13 498.994 1131.8 501.64 1126.8 510.472C1121.6 519.657 1116.35 519.458 1114.62 514.713C1112.89 509.968 1114.73 507.379 1119.49 500.945C1122.15 497.349 1128.14 494.06 1132.14 496.634Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1132.9 491.953C1133.22 491.834 1133.59 492.003 1133.71 492.332C1133.83 492.66 1133.66 493.022 1133.33 493.142C1133 493.262 1132.64 493.092 1132.52 492.764C1132.4 492.436 1132.57 492.073 1132.9 491.953ZM1135.28 493.954C1135.52 493.864 1135.8 493.99 1135.89 494.237C1135.97 494.484 1135.85 494.756 1135.6 494.846C1135.35 494.935 1135.08 494.808 1134.99 494.562C1134.9 494.315 1135.03 494.043 1135.28 493.954ZM1130.14 493.512C1130.38 493.422 1130.66 493.549 1130.75 493.795C1130.84 494.042 1130.71 494.314 1130.46 494.404C1130.22 494.493 1129.94 494.366 1129.85 494.12C1129.76 493.874 1129.89 493.602 1130.14 493.512ZM1132.63 495.206C1132.88 495.116 1133.15 495.243 1133.24 495.49C1133.33 495.736 1133.2 496.008 1132.95 496.098C1132.71 496.188 1132.44 496.06 1132.35 495.814C1132.26 495.568 1132.38 495.295 1132.63 495.206ZM1134.62 492.095C1134.87 492.006 1135.14 492.133 1135.23 492.379C1135.32 492.626 1135.2 492.898 1134.95 492.988C1134.7 493.078 1134.43 492.95 1134.34 492.704C1134.25 492.457 1134.38 492.185 1134.62 492.095ZM1131.41 491.795C1131.66 491.706 1131.93 491.832 1132.02 492.079C1132.11 492.326 1131.98 492.598 1131.74 492.687C1131.49 492.777 1131.22 492.65 1131.13 492.404C1131.04 492.157 1131.17 491.885 1131.41 491.795ZM1131.57 493.593C1131.9 493.474 1132.26 493.643 1132.38 493.971C1132.5 494.3 1132.33 494.662 1132 494.782C1131.67 494.902 1131.31 494.733 1131.19 494.404C1131.07 494.076 1131.24 493.713 1131.57 493.593ZM1133.68 493.837C1134.01 493.718 1134.37 493.887 1134.49 494.215C1134.61 494.544 1134.44 494.907 1134.11 495.026C1133.78 495.146 1133.42 494.977 1133.3 494.648C1133.18 494.32 1133.35 493.957 1133.68 493.837Z"
                  fill="#A39885"
                />
                <path
                  d="M1193.2 665.278C1194.27 662.716 1198.21 654.105 1204.13 651.568C1211.1 648.575 1223.32 650.952 1220.66 658.292C1218.45 664.37 1214.78 666.848 1209.2 668.08C1203.97 669.239 1198.82 667.355 1193.66 666.169C1193.46 666.124 1193.32 666.007 1193.22 665.829C1193.13 665.652 1193.12 665.463 1193.2 665.278ZM1184.9 663.808C1185.06 663.947 1185.25 664 1185.46 663.961C1185.67 663.922 1185.83 663.802 1185.92 663.616C1190.46 654.774 1202.53 641.66 1190.6 632.665C1184.02 627.697 1174.96 636.609 1173.39 643.411C1171.56 651.382 1182.14 661.365 1184.9 663.808ZM1183.43 667.216C1183.64 667.354 1183.74 667.581 1183.72 667.83C1183.69 668.08 1183.54 668.279 1183.3 668.372C1178.01 670.468 1174.28 671.037 1167.68 669.684C1156.88 667.472 1155.24 655.784 1161.04 653.329C1166.85 650.873 1170.42 649.122 1174.38 656.892C1177.32 662.661 1181.48 665.92 1183.43 667.216ZM1184.68 671.788C1182.39 671.745 1174.07 672.183 1171.05 680.514C1167.9 689.224 1180.07 695.196 1185.04 688.17C1187.81 684.243 1185.83 677.117 1185.32 672.373C1185.28 672.043 1185.01 671.794 1184.68 671.788ZM1189.29 669.855C1189.11 669.899 1188.97 670.008 1188.87 670.173C1188.78 670.34 1188.76 670.519 1188.82 670.7C1190.43 675.573 1192.48 686.701 1198.12 686.976C1203.25 687.225 1209.41 680.468 1206.67 674.147C1203.57 666.984 1192.24 669.155 1189.29 669.855Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1188.33 665.409C1188.87 665.213 1189.47 665.491 1189.66 666.031C1189.86 666.57 1189.58 667.168 1189.04 667.365C1188.5 667.561 1187.91 667.282 1187.71 666.742C1187.51 666.203 1187.79 665.605 1188.33 665.409ZM1185.3 665.671C1185.57 665.573 1185.87 665.712 1185.97 665.984C1186.07 666.255 1185.93 666.556 1185.66 666.655C1185.39 666.753 1185.09 666.613 1184.99 666.341C1184.89 666.07 1185.03 665.77 1185.3 665.671ZM1190.26 663.412C1190.53 663.313 1190.83 663.453 1190.93 663.724C1191.03 663.995 1190.89 664.296 1190.62 664.395C1190.34 664.494 1190.04 664.353 1189.95 664.082C1189.85 663.811 1189.99 663.511 1190.26 663.412ZM1191.37 666.466C1191.84 666.295 1192.36 666.537 1192.53 667.008C1192.7 667.479 1192.46 668 1191.99 668.171C1191.52 668.342 1191 668.099 1190.83 667.629C1190.66 667.158 1190.9 666.637 1191.37 666.466ZM1185.9 667.66C1186.56 667.418 1187.3 667.761 1187.54 668.427C1187.78 669.092 1187.44 669.829 1186.77 670.071C1186.11 670.313 1185.37 669.97 1185.13 669.305C1184.89 668.638 1185.23 667.902 1185.9 667.66Z"
                  fill="#A39885"
                />
                <path
                  d="M1034.83 597.959C1033.06 597.747 1027.04 596.809 1024.44 593.596C1021.37 589.805 1020.71 581.832 1025.71 582.2C1029.86 582.504 1032.03 584.344 1033.76 587.575C1035.39 590.608 1035.13 594.121 1035.3 597.519C1035.3 597.647 1035.26 597.761 1035.16 597.849C1035.07 597.935 1034.95 597.974 1034.83 597.959ZM1035.36 603.346C1035.42 603.225 1035.42 603.096 1035.36 602.975C1035.3 602.855 1035.2 602.777 1035.07 602.75C1028.81 601.489 1018.59 596.315 1015.11 605.259C1013.19 610.198 1020.28 614.245 1024.76 614.025C1030.01 613.769 1034.34 605.481 1035.36 603.346ZM1037.73 603.664C1037.78 603.511 1037.9 603.406 1038.06 603.379C1038.22 603.352 1038.37 603.411 1038.47 603.539C1040.69 606.443 1041.69 608.652 1042 612.972C1042.52 620.037 1035.58 623.093 1033.05 619.93C1030.52 616.765 1028.81 614.868 1032.93 611.061C1035.98 608.234 1037.27 605.096 1037.73 603.664ZM1040.34 602.093C1040.71 603.512 1042.44 608.584 1048.11 608.996C1054.05 609.426 1055.62 600.854 1050.41 599.01C1047.49 597.98 1043.43 600.448 1040.59 601.595C1040.39 601.674 1040.28 601.886 1040.34 602.093ZM1038.34 599.576C1038.4 599.683 1038.49 599.752 1038.61 599.781C1038.73 599.809 1038.84 599.788 1038.94 599.719C1041.68 597.876 1048.2 594.665 1047.38 591.129C1046.64 587.917 1041.39 585.287 1037.96 588.082C1034.07 591.248 1037.39 597.877 1038.34 599.576Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1035.76 600.947C1035.54 600.647 1035.61 600.229 1035.91 600.014C1036.21 599.798 1036.62 599.867 1036.84 600.166C1037.06 600.465 1036.99 600.883 1036.69 601.099C1036.39 601.314 1035.97 601.247 1035.76 600.947ZM1036.45 602.776C1036.34 602.626 1036.37 602.416 1036.52 602.308C1036.67 602.199 1036.88 602.232 1036.99 602.383C1037.1 602.534 1037.07 602.745 1036.92 602.853C1036.77 602.962 1036.56 602.927 1036.45 602.776ZM1034.18 600.106C1034.08 599.955 1034.11 599.745 1034.26 599.637C1034.41 599.528 1034.62 599.561 1034.73 599.712C1034.84 599.862 1034.8 600.073 1034.65 600.182C1034.5 600.29 1034.29 600.256 1034.18 600.106ZM1035.88 598.886C1035.69 598.624 1035.75 598.259 1036.01 598.071C1036.27 597.882 1036.64 597.942 1036.83 598.203C1037.01 598.464 1036.95 598.828 1036.69 599.017C1036.43 599.205 1036.07 599.146 1035.88 598.886ZM1037.57 602.059C1037.84 602.429 1038.35 602.513 1038.72 602.247C1039.09 601.981 1039.18 601.465 1038.91 601.096C1038.64 600.727 1038.13 600.642 1037.76 600.908C1037.39 601.175 1037.31 601.69 1037.57 602.059Z"
                  fill="#A39885"
                />
                <path
                  d="M1117.39 696.402C1116.95 696.219 1116.09 695.727 1115.44 694.502C1114.52 692.776 1111.9 693.359 1111.28 693.138C1110.66 692.916 1108.37 694.668 1108.06 695.901C1107.75 697.135 1108.51 699.62 1110.3 699.831C1111.59 699.982 1113.11 699.802 1114.3 699.29C1115.53 698.761 1116.55 697.711 1117.46 696.736L1117.51 696.549L1117.39 696.402Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1117.08 696.065C1116.57 695.877 1115.57 695.585 1114.59 695.728C1113.18 695.932 1111.2 697.497 1109.91 694.61C1108.61 691.722 1110.41 689.952 1112.48 690.968C1114.55 691.985 1114.42 691.671 1115.19 691.708C1115.96 691.745 1115.77 693.382 1116 694.165C1116.24 694.95 1116.97 695.269 1117.28 695.734C1117.34 695.815 1117.34 695.915 1117.3 695.991L1117.08 696.065Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1116.67 691.847C1115.96 692.283 1114.87 693.207 1115.61 694.427C1116.01 695.093 1116.43 696.02 1115.68 697.453C1115.44 697.92 1115.37 698.604 1116.01 699.512L1116.19 699.572L1116.31 699.467C1116.25 698.996 1116.35 698.54 1116.58 698.124C1117.35 696.769 1118.42 696.272 1118.33 695.908C1118.2 695.339 1116.56 695.172 1116.55 693.195C1116.55 692.808 1116.67 692.393 1116.92 691.959L1116.86 691.838L1116.67 691.847Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1183.08 711.117C1182.39 711.695 1180.82 712.692 1178.19 712.716C1174.5 712.75 1173.18 717.641 1172.27 718.486C1171.36 719.332 1172.29 724.702 1174.08 726.301C1175.88 727.901 1180.7 728.806 1182.62 725.981C1184.01 723.952 1185.03 721.258 1185.22 718.806C1185.41 716.283 1184.54 713.658 1183.7 711.288C1183.66 711.163 1183.56 711.074 1183.44 711.04C1183.31 711.004 1183.18 711.032 1183.08 711.117Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1183.43 710.712C1182.35 711.354 1180.2 712.469 1177.92 712.773C1174.64 713.208 1169.49 711.464 1167.78 717.534C1166.08 723.603 1170.92 725.821 1175.17 722.757C1179.42 719.69 1179.28 720.339 1181.01 719.825C1182.74 719.313 1181.61 716.41 1181.79 714.832C1181.98 713.255 1183.5 712.248 1184.02 711.207C1184.11 711.026 1184.08 710.838 1183.95 710.725C1183.81 710.61 1183.61 710.605 1183.43 710.712Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1175.57 708.558C1175.68 710.118 1176.27 712.751 1178.96 712.585C1180.43 712.495 1182.35 712.611 1184.09 715.113C1184.66 715.928 1185.75 716.633 1187.83 716.357C1187.94 716.345 1188.04 716.239 1188.09 716.106C1188.14 715.974 1188.11 715.854 1188.02 715.82C1187.18 715.508 1186.5 714.939 1186.01 714.185C1184.41 711.723 1184.51 709.498 1183.83 709.319C1182.76 709.04 1181.05 711.639 1177.73 709.93C1177.07 709.594 1176.48 709.032 1175.98 708.228C1175.93 708.145 1175.82 708.143 1175.72 708.224C1175.62 708.304 1175.56 708.44 1175.57 708.558Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1156.18 642.101C1156.6 641.875 1157.52 641.527 1158.88 641.795C1160.81 642.174 1162.01 639.779 1162.57 639.438C1163.14 639.098 1163.23 636.215 1162.47 635.194C1161.71 634.173 1159.31 633.188 1158.01 634.445C1157.08 635.348 1156.26 636.636 1155.9 637.886C1155.53 639.173 1155.7 640.627 1155.88 641.946L1155.99 642.102L1156.18 642.101Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1156.64 642.079C1157.11 641.801 1157.96 641.211 1158.48 640.358C1159.21 639.141 1159.25 636.619 1162.3 637.441C1165.36 638.263 1165.59 640.781 1163.5 641.739C1161.4 642.696 1161.72 642.799 1161.2 643.371C1160.69 643.946 1159.54 642.762 1158.79 642.445C1158.04 642.127 1157.33 642.491 1156.77 642.443C1156.67 642.434 1156.59 642.375 1156.56 642.292C1156.53 642.208 1156.56 642.124 1156.64 642.079Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1160.16 644.426C1160.27 643.605 1160.25 642.176 1158.84 641.975C1158.06 641.865 1157.08 641.599 1156.45 640.115C1156.24 639.632 1155.75 639.15 1154.64 639.07L1154.48 639.172L1154.49 639.328C1154.89 639.58 1155.18 639.947 1155.35 640.39C1155.92 641.84 1155.63 642.981 1155.97 643.146C1156.49 643.407 1157.65 642.242 1159.19 643.483C1159.49 643.726 1159.74 644.082 1159.92 644.553L1160.05 644.582L1160.16 644.426Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1053.5 717.672C1052.89 718.343 1051.48 719.555 1048.89 719.956C1045.24 720.521 1044.64 725.55 1043.86 726.518C1043.08 727.486 1044.77 732.667 1046.77 733.992C1048.78 735.318 1053.68 735.519 1055.18 732.448C1056.26 730.241 1056.88 727.427 1056.72 724.974C1056.54 722.45 1055.31 719.977 1054.14 717.752C1054.07 717.634 1053.97 717.56 1053.84 717.545C1053.7 717.527 1053.58 717.573 1053.5 717.672Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1053.78 717.221C1052.8 718.012 1050.84 719.423 1048.62 720.053C1045.45 720.953 1040.1 719.968 1039.28 726.22C1038.46 732.471 1043.58 733.971 1047.34 730.326C1051.11 726.682 1051.06 727.344 1052.7 726.589C1054.33 725.832 1052.8 723.122 1052.76 721.534C1052.72 719.946 1054.07 718.73 1054.44 717.626C1054.5 717.434 1054.45 717.251 1054.3 717.159C1054.15 717.064 1053.94 717.09 1053.78 717.221Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1045.69 716.219C1046.03 717.747 1047 720.267 1049.63 719.716C1051.07 719.416 1052.98 719.255 1055.07 721.48C1055.75 722.206 1056.93 722.747 1058.95 722.175C1059.05 722.147 1059.14 722.027 1059.17 721.889C1059.2 721.751 1059.15 721.637 1059.06 721.617C1058.18 721.428 1057.43 720.963 1056.84 720.288C1054.89 718.081 1054.68 715.864 1053.98 715.786C1052.88 715.664 1051.56 718.48 1048.03 717.267C1047.33 717.028 1046.67 716.557 1046.05 715.833C1045.99 715.759 1045.89 715.772 1045.8 715.866C1045.71 715.959 1045.67 716.104 1045.69 716.219Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M936.745 708.764C936.536 708.143 936.276 706.819 936.949 705.041C937.899 702.53 934.935 700.356 934.604 699.517C934.271 698.677 930.396 697.892 928.842 698.684C927.289 699.477 925.408 702.503 926.811 704.548C927.82 706.016 929.373 707.417 930.981 708.188C932.639 708.98 934.642 709.084 936.467 709.14C936.564 709.144 936.646 709.102 936.704 709.024C936.761 708.947 936.776 708.854 936.745 708.764Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M936.819 708.145C936.55 707.447 935.948 706.151 934.914 705.264C933.435 703.999 930.034 703.371 931.841 699.425C933.65 695.478 937.107 695.742 937.924 698.793C938.742 701.846 938.953 701.435 939.61 702.263C940.268 703.092 938.406 704.372 937.805 705.317C937.204 706.264 937.534 707.305 937.341 708.053C937.307 708.183 937.209 708.28 937.089 708.3C936.969 708.322 936.863 708.261 936.819 708.145Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M940.798 703.909C939.712 703.577 937.774 703.285 937.181 705.147C936.856 706.163 936.273 707.428 934.122 707.952C933.421 708.123 932.657 708.674 932.296 710.154C932.278 710.227 932.321 710.328 932.398 710.394C932.477 710.461 932.565 710.471 932.611 710.42C933.043 709.935 933.607 709.626 934.245 709.492C936.332 709.056 937.81 709.709 938.109 709.295C938.58 708.648 937.273 706.805 939.301 705.008C939.699 704.656 940.235 704.404 940.913 704.274C940.981 704.261 941.011 704.189 940.983 704.101C940.955 704.012 940.88 703.934 940.798 703.909Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M908.497 725.606C908.478 726.057 908.316 726.978 907.438 727.959C906.2 729.346 907.573 731.487 907.578 732.113C907.583 732.738 909.893 734.209 911.095 734.083C912.295 733.96 914.265 732.47 913.865 730.803C913.579 729.602 912.924 728.311 912.077 727.411C911.205 726.487 909.936 725.922 908.771 725.432L908.589 725.446L908.497 725.606Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M908.464 725.338C908.338 725.958 908.026 727.132 907.365 728.084C906.42 729.446 904.03 730.769 905.708 733.456C907.384 736.145 909.845 735.095 910.146 732.48C910.445 729.864 910.635 730.136 911.031 729.321C911.426 728.506 909.966 727.943 909.443 727.34C908.918 726.737 909.059 725.83 908.848 725.285C908.812 725.191 908.733 725.138 908.645 725.151C908.556 725.162 908.485 725.237 908.464 725.338Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M905.004 727.53C905.622 728.015 906.802 728.686 907.65 727.63C908.112 727.054 908.803 726.383 910.325 726.58C910.819 726.644 911.45 726.477 912.051 725.612L912.045 725.431L911.914 725.362C911.514 725.567 911.074 725.626 910.627 725.554C909.169 725.317 908.379 724.527 908.081 724.719C907.616 725.021 908.002 726.537 906.244 727.192C905.899 727.32 905.492 727.351 905.02 727.265L904.934 727.36L905.004 727.53Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M916.602 672.398C916.385 671.689 916.131 670.171 916.956 668.17C918.119 665.342 914.818 662.771 914.468 661.804C914.118 660.838 909.731 659.821 907.936 660.673C906.142 661.521 903.901 664.908 905.434 667.275C906.534 668.981 908.256 670.625 910.063 671.556C911.92 672.514 914.198 672.696 916.271 672.817C916.383 672.824 916.48 672.782 916.546 672.696C916.615 672.61 916.634 672.505 916.602 672.398Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M916.799 672.795C916.655 671.765 916.497 669.775 917.002 667.937C917.721 665.307 920.705 661.949 916.633 658.7C912.562 655.446 909.32 658.421 910.284 662.641C911.251 666.862 910.808 666.541 910.64 668.023C910.474 669.503 913.046 669.579 914.187 670.227C915.33 670.875 915.608 672.359 916.232 673.089C916.339 673.213 916.492 673.252 916.622 673.185C916.753 673.119 916.823 672.965 916.799 672.795Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M920.966 667.504C919.741 667.09 917.545 666.696 916.807 668.797C916.407 669.943 915.702 671.361 913.234 671.889C912.431 672.06 911.545 672.664 911.087 674.333C911.063 674.416 911.107 674.532 911.195 674.61C911.281 674.687 911.383 674.704 911.435 674.647C911.943 674.109 912.593 673.777 913.327 673.644C915.717 673.214 917.374 674.007 917.732 673.546C918.286 672.825 916.858 670.684 919.227 668.707C919.692 668.319 920.307 668.05 921.085 667.924C921.166 667.911 921.198 667.832 921.168 667.729C921.141 667.624 921.058 667.534 920.966 667.504Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M996.595 561.757C996.386 561.137 996.125 559.813 996.798 558.034C997.748 555.523 994.785 553.349 994.454 552.51C994.121 551.671 990.246 550.885 988.691 551.678C987.139 552.47 985.258 555.496 986.661 557.541C987.67 559.009 989.223 560.41 990.831 561.182C992.488 561.973 994.492 562.077 996.316 562.133C996.413 562.137 996.496 562.095 996.554 562.017C996.611 561.941 996.626 561.847 996.595 561.757Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M996.669 561.139C996.4 560.441 995.798 559.144 994.764 558.258C993.285 556.993 989.884 556.365 991.691 552.419C993.5 548.472 996.957 548.736 997.774 551.787C998.592 554.84 998.803 554.429 999.46 555.257C1000.12 556.086 998.256 557.366 997.656 558.31C997.054 559.258 997.384 560.299 997.191 561.047C997.157 561.177 997.059 561.274 996.939 561.294C996.819 561.316 996.713 561.255 996.669 561.139Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1000.65 556.902C999.562 556.571 997.624 556.278 997.031 558.141C996.706 559.157 996.122 560.422 993.972 560.946C993.27 561.117 992.507 561.667 992.146 563.148C992.127 563.221 992.17 563.321 992.248 563.387C992.327 563.454 992.415 563.464 992.461 563.413C992.893 562.928 993.456 562.62 994.094 562.485C996.182 562.049 997.66 562.703 997.959 562.288C998.43 561.641 997.122 559.798 999.151 558.001C999.549 557.65 1000.09 557.398 1000.76 557.267C1000.83 557.255 1000.86 557.183 1000.83 557.095C1000.81 557.005 1000.73 556.927 1000.65 556.902Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1163.59 453.996C1163.28 453.661 1162.57 453.059 1161.26 452.872C1159.42 452.607 1159.1 450.083 1158.7 449.601C1158.3 449.119 1159.13 446.507 1160.13 445.831C1161.13 445.155 1163.59 445.029 1164.36 446.564C1164.91 447.667 1165.24 449.077 1165.17 450.311C1165.1 451.579 1164.49 452.828 1163.91 453.953L1163.76 454.058L1163.59 453.996Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1163.74 454.221C1163.24 453.829 1162.25 453.13 1161.13 452.825C1159.53 452.389 1156.85 452.911 1156.4 449.775C1155.96 446.638 1158.52 445.859 1160.43 447.67C1162.34 449.482 1162.31 449.149 1163.14 449.52C1163.97 449.892 1163.21 451.262 1163.2 452.06C1163.19 452.858 1163.87 453.462 1164.06 454.015C1164.1 454.111 1164.07 454.203 1163.99 454.25C1163.92 454.297 1163.82 454.286 1163.74 454.221Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1159.68 454.766C1159.84 453.997 1160.31 452.726 1161.64 452.989C1162.36 453.133 1163.32 453.203 1164.36 452.075C1164.7 451.707 1165.29 451.43 1166.31 451.706L1166.42 451.849L1166.36 451.986C1165.92 452.086 1165.55 452.323 1165.25 452.665C1164.29 453.784 1164.19 454.898 1163.84 454.942C1163.29 455.009 1162.61 453.6 1160.84 454.228C1160.5 454.351 1160.16 454.592 1159.86 454.958L1159.73 454.943L1159.68 454.766Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M959.705 546.076C959.268 546.193 958.341 546.311 957.143 545.764C955.451 544.993 953.815 546.94 953.219 547.131C952.624 547.321 951.905 549.965 952.382 551.074C952.856 552.184 954.863 553.622 956.337 552.746C957.398 552.116 958.437 551.107 959.044 550.03C959.668 548.923 959.831 547.544 959.952 546.287L959.884 546.116L959.705 546.076Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M959.951 545.965C959.321 546.028 958.108 546.08 957.002 545.731C955.421 545.233 953.449 543.344 951.381 545.744C949.311 548.143 951.044 550.181 953.63 549.692C956.218 549.2 956.014 549.463 956.909 549.598C957.805 549.734 957.909 548.172 958.329 547.494C958.75 546.814 959.657 546.679 960.116 546.316C960.194 546.254 960.221 546.162 960.183 546.081C960.147 546.001 960.054 545.955 959.951 545.965Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M956.831 543.312C956.551 544.047 956.261 545.372 957.521 545.869C958.207 546.138 959.055 546.598 959.318 548.11C959.404 548.602 959.75 549.154 960.755 549.471L960.926 549.411L960.953 549.267C960.638 548.946 960.451 548.543 960.387 548.095C960.18 546.632 960.7 545.642 960.428 545.416C960.002 545.062 958.669 545.88 957.521 544.396C957.297 544.104 957.146 543.725 957.089 543.249L956.972 543.194L956.831 543.312Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1116.99 430.381C1116.14 429.973 1114.52 428.905 1113.38 426.433C1111.77 422.939 1106.57 423.787 1105.37 423.282C1104.18 422.778 1099.49 425.957 1098.73 428.342C1097.98 430.729 1099.19 435.693 1102.69 436.308C1105.21 436.753 1108.2 436.569 1110.61 435.701C1113.08 434.803 1115.2 432.853 1117.09 431.043C1117.19 430.946 1117.23 430.825 1117.21 430.685C1117.19 430.549 1117.11 430.438 1116.99 430.381Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1116.43 429.683C1115.44 429.259 1113.51 428.571 1111.57 428.741C1108.79 428.983 1104.73 431.83 1102.5 426.018C1100.29 420.201 1104.03 416.93 1107.97 419.158C1111.92 421.389 1111.71 420.761 1113.21 420.92C1114.72 421.078 1114.16 424.27 1114.53 425.835C1114.89 427.401 1116.29 428.11 1116.86 429.056C1116.96 429.223 1116.96 429.422 1116.86 429.564C1116.76 429.708 1116.59 429.755 1116.43 429.683Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1116.09 421.36C1114.66 422.136 1112.41 423.825 1113.73 426.304C1114.44 427.657 1115.14 429.525 1113.52 432.252C1112.99 433.139 1112.79 434.474 1113.94 436.329C1114 436.423 1114.14 436.481 1114.29 436.468C1114.43 436.453 1114.54 436.373 1114.53 436.276C1114.47 435.347 1114.71 434.46 1115.22 433.672C1116.87 431.1 1119.02 430.243 1118.9 429.518C1118.71 428.388 1115.51 427.874 1115.71 423.997C1115.75 423.234 1116.03 422.431 1116.58 421.607C1116.64 421.526 1116.59 421.421 1116.48 421.364C1116.36 421.3 1116.2 421.3 1116.09 421.36Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M1153.52 573.326L1162.45 564.667C1162.52 564.605 1162.55 564.521 1162.53 564.433C1162.51 564.345 1162.45 564.278 1162.37 564.247C1161.1 563.794 1156.95 562.136 1153.02 558.755C1148.32 554.705 1139.16 551.141 1132.53 560.275C1125.91 569.409 1142.16 584.796 1153.52 573.326ZM1164.31 559.878C1164.28 559.955 1164.23 560.012 1164.15 560.04C1164.08 560.068 1164 560.06 1163.93 560.017C1159.93 557.505 1150.25 559.52 1149.35 545.328C1148.43 530.8 1154.96 533.844 1161.24 537.155C1167.51 540.466 1170.64 546.67 1168.74 549.113C1167.05 551.272 1164.8 558.282 1164.31 559.878ZM1174.64 562.498C1181.31 562.602 1187.1 562.191 1188.27 553.173C1189.43 544.155 1179.22 539.354 1172.9 545.496C1167.06 551.169 1168.55 559.766 1168.81 561.043C1168.83 561.143 1168.9 561.216 1169 561.239L1174.64 562.498ZM1170.05 566.662C1171.61 565.739 1184.69 558.368 1188.89 568.57C1193.37 579.426 1181.22 582.275 1178.56 580.713C1172.61 577.222 1171.14 573.174 1169.93 566.927C1169.91 566.82 1169.96 566.718 1170.05 566.662ZM1166.02 568.017C1168.06 572.419 1173.99 579.398 1172.84 583.96C1171.81 588.097 1166.68 592.632 1162.87 593.495C1157.79 594.646 1150.9 593.225 1154.07 583.952C1156.74 576.14 1160.16 573.086 1165.62 567.939L1165.84 567.875C1165.92 567.89 1165.99 567.941 1166.02 568.017Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M1166.31 564.411C1166.93 564.186 1167.61 564.505 1167.84 565.123C1168.06 565.743 1167.75 566.427 1167.13 566.652C1166.51 566.877 1165.82 566.558 1165.6 565.939C1165.37 565.32 1165.69 564.636 1166.31 564.411ZM1167.48 567.286C1167.83 567.16 1168.21 567.341 1168.34 567.686C1168.47 568.034 1168.29 568.417 1167.94 568.543C1167.59 568.67 1167.21 568.491 1167.08 568.143C1166.96 567.798 1167.14 567.413 1167.48 567.286ZM1162.87 566.617C1163.22 566.491 1163.6 566.669 1163.73 567.016C1163.85 567.363 1163.67 567.747 1163.33 567.874C1162.98 567.999 1162.6 567.821 1162.47 567.474C1162.34 567.127 1162.52 566.743 1162.87 566.617ZM1161.73 561.074C1162.07 560.947 1162.46 561.126 1162.58 561.473C1162.71 561.82 1162.53 562.203 1162.18 562.33C1161.84 562.456 1161.45 562.277 1161.33 561.93C1161.2 561.583 1161.38 561.2 1161.73 561.074ZM1163.81 562.815C1164.15 562.689 1164.54 562.867 1164.66 563.214C1164.79 563.562 1164.61 563.945 1164.26 564.071C1163.92 564.197 1163.53 564.019 1163.41 563.671C1163.28 563.325 1163.46 562.941 1163.81 562.815ZM1169.03 562.975C1169.37 562.848 1169.76 563.027 1169.88 563.374C1170.01 563.721 1169.83 564.104 1169.48 564.231C1169.14 564.357 1168.75 564.178 1168.63 563.831C1168.5 563.484 1168.68 563.101 1169.03 562.975ZM1165.77 559.789C1166.39 559.564 1167.07 559.882 1167.29 560.501C1167.52 561.12 1167.2 561.805 1166.58 562.03C1165.96 562.255 1165.28 561.935 1165.05 561.317C1164.83 560.697 1165.15 560.014 1165.77 559.789Z"
                  fill="#A39885"
                />
              </g>
            </svg>

            {/* CONTAINER 2: SafeZoneWrapper */}
            <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
              {/* CONTAINER 3: Inner Content Container */}
              <div className="relative w-full h-full z-10 flex gap-[60px] p-[20px]">
                {/* PAGE 4 (Left Column) */}
                <div className="w-1/2 flex flex-col gap-4 relative z-[1]">
                  {/* image1 */}

                  {/* LAYER 1: Outer Slot Container */}
                  <div
                    data-image-slot="true"
                    className="w-full h-[770px] bg-transparent shadow-sm place-self-center relative overflow-hidden group cursor-pointer "
                    onMouseEnter={() => setHoveredSlot("image1")}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onClick={(e) => {
                      if (e.altKey) return;
                      e.stopPropagation();
                      setActiveSlot("image1");
                    }}
                  >
                    {/* Canva-Style Box Indicator */}
                    <BoxIndicator isVisible={isSlotActive("image1")} />

                    {/* LAYER 2: Middle Mouse Event Container */}
                    <div
                      className="w-full h-full relative overflow-hidden flex items-center justify-center"
                      onMouseMove={(e) => handleMouseMove("image1", e)}
                      onMouseUp={() => handleMouseUp("image1")}
                      onMouseLeave={() => handleMouseLeave("image1")}
                    >
                      {images.image1 ? (
                        <>
                          {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                          <div
                            className="w-full h-full cursor-grab active:cursor-grabbing"
                            onMouseDown={(e) => handleMouseDown("image1", e)}
                          >
                            <ImageEditor
                              src={images.image1}
                              scale={scale.image1}
                              position={position.image1}
                              rotation={rotation.image1}
                                  isProcessing={processingSlots.image1}
                                objectFit="cover"
                            />
                          </div>

                          {/* Zoom Controls */}
                          <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                            <button
                              type="button"
                              onClick={() => handleZoom("image1", "in")}
                              className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                              title="Zoom In"
                            >
                              <ZoomIn className="w-4 h-4 text-gray-700" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleZoom("image1", "out")}
                              className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                              title="Zoom Out"
                            >
                              <ZoomOut className="w-4 h-4 text-gray-700" />
                            </button>
                          </div>

                          {/* Rotate */}
                          <button
                            type="button"
                            onClick={() => handleRotate("image1")}
                            className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                            title="Rotate image"
                          >
                            <RotateCw className="w-4 h-4 text-gray-700" />
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={(e) => openImageSourceModal("image1", e)}
                            className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            title="Edit image"
                          >
                            <Pencil className="w-4 h-4 text-gray-700" />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete("image1", fileInputRef1)
                            }
                            className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            title="Delete image"
                          >
                            <Trash className="w-4 h-4 text-red-500" />
                          </button>
                        </>
                      ) : (
                        <div
                          data-html2canvas-ignore="true"
                          onClick={(e) => openImageSourceModal("image1", e)}
                          className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                        >
                          Select Image
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        ref={fileInputRef1}
                        onChange={(e) => handleImageChange("image1", e)}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* image2 and Contact details row */}
                  <div className="flex gap-4 items-start">
                    <div className="w-[200px] shrink-0">
                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        data-slot-type="logo"
                        data-logo-slot="true"
                        className={`w-full h-[110px] place-self-center relative overflow-hidden group cursor-pointer transition-all ${
                          (imageSettings.image2?.showBg ?? true)
                            ? "bg-white"
                            : "bg-transparent"
                        } ${
                          (imageSettings.image2?.showBorder ?? true)
                            ? "border-[3px] border-white"
                            : "border-0"
                        } ${
                          (imageSettings.image2?.showShadow ?? true)
                            ? "shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                            : "shadow-none"
                        }`}
                        onMouseEnter={() => setHoveredSlot("image2")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image2");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image2")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image2", e)}
                          onMouseUp={() => handleMouseUp("image2")}
                          onMouseLeave={() => handleMouseLeave("image2")}
                        >
                          {images.image2 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image2", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image2}
                                  scale={scale.image2}
                                  position={position.image2}
                                  rotation={rotation.image2}
                                  isProcessing={processingSlots.image2}
                                  objectFit="contain"
                                />
                              </div>

                              {/* BG, Border & Shadow Toggles */}
                              {renderLogoStyleControls("image2")}

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image2", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image2", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image2")}
                                className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image2", e)
                                }
                                className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image2", fileInputRef2)
                                }
                                className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) => openImageSourceModal("image2", e)}
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400 text-[11px] font-medium"
                            >
                              Select Logo
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef2}
                            onChange={(e) => handleImageChange("image2", e)}
                            className="hidden"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Contact Section */}
                    <div
                      data-safezone-container="true"
                      className={`flex-1 flex flex-col relative z-[19] border-[3.5px] border-solid border-transparent rounded-lg p-2 transition-all duration-150 group/sec ${
                        lockedSections.contact
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                    >
                      {/* Lock button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("contact");
                        }}
                        className={`absolute top-1 right-1 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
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

                      {/* Contact Label */}
                      <StyledInput
                        value={contactLabel}
                        onChange={(e) => setContactLabel(e.target.value)}
                        onChangeStyle={(s) =>
                          updateFieldStyle("contactLabel", s)
                        }
                        inputStyle={fieldStyles.contactLabel}
                        className="text-[14px] text-white bg-transparent text-left focus:outline-none border-none placeholder-gray-200 uppercase font-normal"
                        style={{ fontFamily: "TrajanProRegular, serif" }}
                        placeholder="CONTACT:"
                      />

                      {/* Agent Name */}
                      {!isFieldDeleted("contactName") && (
                        <DraggableBox
                          id="contactName"
                          position={fieldPositions.contactName}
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
                          <StyledInput
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("fullName", s)
                            }
                            inputStyle={fieldStyles.fullName}
                            className="text-[14px] text-white h-auto leading-[1.2] bg-transparent text-left w-[270px] focus:outline-none border-none placeholder-white font-normal"
                            style={{ fontFamily: "TrajanProRegular, serif" }}
                            placeholder="FIRSTNAME LASTNAME"
                          />
                        </DraggableBox>
                      )}

                      {/* Brokerage / Property Name */}
                      {!isFieldDeleted("contactBrokerage") && (
                        <DraggableBox
                          id="contactBrokerage"
                          position={fieldPositions.contactBrokerage}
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
                            onChangeStyle={(s) =>
                              updateFieldStyle("propertyName", s)
                            }
                            inputStyle={fieldStyles.propertyName}
                            className="text-[14px] font-normal font-alexandria h-auto leading-[1.2] bg-transparent text-left w-[270px] text-black focus:outline-none border-none placeholder-black"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="MACDONALD  Realty"
                          />
                        </DraggableBox>
                      )}

                      {/* Phone */}
                      {!isFieldDeleted("contactPhone") && (
                        <DraggableBox
                          id="contactPhone"
                          position={fieldPositions.contactPhone}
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
                          <div className="flex gap-2 font-normal font-alexandria text-[14px] text-black items-center">
                            <StyledInput
                              value={phoneLabel}
                              onChange={(e) => setPhoneLabel(e.target.value)}
                              onChangeStyle={(s) =>
                                updateFieldStyle("phoneLabel", s)
                              }
                              inputStyle={fieldStyles.phoneLabel}
                              className="text-[14px] font-normal font-alexandria text-black bg-transparent focus:outline-none border-none"
                              style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                              placeholder="Phone:"
                              wrapperClassName="w-auto"
                            />
                            <StyledInput
                              value={number}
                              onChange={(e) => setNumber(e.target.value)}
                              onChangeStyle={(s) =>
                                updateFieldStyle("number", s)
                              }
                              inputStyle={fieldStyles.number}
                              className="font-normal font-alexandria text-[14px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-black"
                              style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                              placeholder="604.000.0000"
                            />
                          </div>
                        </DraggableBox>
                      )}

                      {/* Email */}
                      {!isFieldDeleted("contactEmail") && (
                        <DraggableBox
                          id="contactEmail"
                          position={fieldPositions.contactEmail}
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
                          <div className="flex gap-2 font-normal font-alexandria text-[14px] text-black items-center">
                            <StyledInput
                              value={emailLabel}
                              onChange={(e) => setEmailLabel(e.target.value)}
                              onChangeStyle={(s) =>
                                updateFieldStyle("emailLabel", s)
                              }
                              inputStyle={fieldStyles.emailLabel}
                              className="text-[14px] font-normal font-alexandria text-black bg-transparent focus:outline-none border-none"
                              style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                              placeholder="Email:"
                              wrapperClassName="w-auto"
                            />
                            <StyledInput
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              onChangeStyle={(s) =>
                                updateFieldStyle("email", s)
                              }
                              inputStyle={fieldStyles.email}
                              className="font-normal font-alexandria text-[14px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-black"
                              style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                              placeholder="Enter email here"
                            />
                          </div>
                        </DraggableBox>
                      )}
                    </div>
                  </div>

                  {/* Footer Section (Disclaimer & Printed By) with Drag & Lock */}
                  <div
                    data-safezone-container="true"
                    className={`w-full flex flex-col gap-2 rounded-lg p-2 border-[3.5px] border-solid border-transparent transition-all duration-150 relative group/sec ${
                      lockedSections.footer
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                    }`}
                  >
                    {/* Lock button */}
                    <button
                      type="button"
                      data-html2canvas-ignore="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSectionLock("footer");
                      }}
                      className={`absolute top-1 right-1 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                        lockedSections.footer
                          ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                          : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                      }`}
                      title={
                        lockedSections.footer
                          ? "Unlock Footer Section"
                          : "Lock Footer Section"
                      }
                    >
                      {lockedSections.footer ? (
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

                    {/* Disclaimer & Equal Housing / Realtor SVG logo */}
                    {!isFieldDeleted("contactDisclaimer") && (
                      <DraggableBox
                        id="contactDisclaimer"
                        position={fieldPositions.contactDisclaimer}
                        onPositionChange={updateFieldPosition}
                        label="Disclaimer"
                        zoom={0.55}
                        disabled={lockedSections.footer}
                        containerClassName="w-full"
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
                        <div className="text-start mt-1 font-thin flex gap-2 text-white items-start">
                          <span className="flex flex-col mt-1 shrink-0">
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
                          <StyledInput
                            value={disclaimerText}
                            rows={3}
                            onChange={(e) => setDisclaimerText(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("disclaimerText", s)
                            }
                            inputStyle={fieldStyles.disclaimerText}
                            className="text-[10px] font-bold text-white bg-transparent leading-tight focus:outline-none border-none placeholder-gray-200"
                            placeholder="All information deemed reliable..."
                          />
                        </div>
                      </DraggableBox>
                    )}

                    {/* Printed By */}
                    {!isFieldDeleted("printedByText") && (
                      <DraggableBox
                        id="printedByText"
                        position={fieldPositions.printedByText}
                        onPositionChange={updateFieldPosition}
                        label="Printed By"
                        zoom={0.55}
                        disabled={lockedSections.footer}
                        containerClassName="w-full"
                        onDelete={() =>
                          removeStandardField(
                            "printedByText",
                            "Printed By",
                            printedByText,
                            "Page 4 - Footer",
                            fieldStyles.printedByText,
                          )
                        }
                        deleteTitle="Remove Printed By"
                      >
                        <div className="text-[15px] font-bold text-white">
                          <StyledInput
                            value={printedByText}
                            onChange={(e) => setPrintedByText(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("printedByText", s)
                            }
                            inputStyle={fieldStyles.printedByText}
                            className="text-[15px] font-bold text-white bg-transparent focus:outline-none border-none"
                            placeholder="DESIGNED AND PRINTED BY BC FLOOR PLANS"
                          />
                        </div>
                      </DraggableBox>
                    )}
                  </div>
                </div>

                {/* PAGE 1 (Right Column) */}
                <div className="w-1/2 flex flex-col relative z-[1] gap-4">
                  {/* image3 */}

                  {/* LAYER 1: Outer Slot Container */}
                  <div
                    data-image-slot="true"
                    className="w-full h-[450px] bg-white place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                    onMouseEnter={() => setHoveredSlot("image3")}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onClick={(e) => {
                      if (e.altKey) return;
                      e.stopPropagation();
                      setActiveSlot("image3");
                    }}
                  >
                    {/* Canva-Style Box Indicator */}
                    <BoxIndicator isVisible={isSlotActive("image3")} />

                    {/* LAYER 2: Middle Mouse Event Container */}
                    <div
                      className="w-full h-full relative overflow-hidden flex items-center justify-center"
                      onMouseMove={(e) => handleMouseMove("image3", e)}
                      onMouseUp={() => handleMouseUp("image3")}
                      onMouseLeave={() => handleMouseLeave("image3")}
                    >
                      {images.image3 ? (
                        <>
                          {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                          <div
                            className="w-full h-full cursor-grab active:cursor-grabbing"
                            onMouseDown={(e) => handleMouseDown("image3", e)}
                          >
                            <ImageEditor
                              src={images.image3}
                              scale={scale.image3}
                              position={position.image3}
                              rotation={rotation.image3}
                                  isProcessing={processingSlots.image3}
                                objectFit="cover"
                            />
                          </div>

                          {/* Zoom Controls */}
                          <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                            <button
                              type="button"
                              onClick={() => handleZoom("image3", "in")}
                              className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                              title="Zoom In"
                            >
                              <ZoomIn className="w-4 h-4 text-gray-700" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleZoom("image3", "out")}
                              className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                              title="Zoom Out"
                            >
                              <ZoomOut className="w-4 h-4 text-gray-700" />
                            </button>
                          </div>

                          {/* Rotate */}
                          <button
                            type="button"
                            onClick={() => handleRotate("image3")}
                            className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                            title="Rotate image"
                          >
                            <RotateCw className="w-4 h-4 text-gray-700" />
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={(e) => openImageSourceModal("image3", e)}
                            className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            title="Edit image"
                          >
                            <Pencil className="w-4 h-4 text-gray-700" />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete("image3", fileInputRef3)
                            }
                            className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            title="Delete image"
                          >
                            <Trash className="w-4 h-4 text-red-500" />
                          </button>
                        </>
                      ) : (
                        <div
                          data-html2canvas-ignore="true"
                          onClick={(e) => openImageSourceModal("image3", e)}
                          className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                        >
                          Select Image
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        ref={fileInputRef3}
                        onChange={(e) => handleImageChange("image3", e)}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* Address Section */}
                  <div
                    data-safezone-container="true"
                    className={`flex w-full flex-col justify-center relative z-[19] items-center border-[3.5px] border-solid border-transparent rounded-lg p-2 transition-all duration-150 group/sec ${
                      lockedSections.address
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                    }`}
                  >
                    {/* Lock button */}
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

                    {(!isFieldDeleted("addressCode") ||
                      !isFieldDeleted("roadName") ||
                      !isFieldDeleted("roadLabelBefore") ||
                      !isFieldDeleted("roadLabelAfter")) && (
                      <div className="text-[28px] font-light leading-[1.2] mt-0 text-white flex items-center justify-center gap-2 whitespace-nowrap flex-nowrap shrink-0">
                        {!isFieldDeleted("addressCode") && (
                          <DraggableBox
                            id="addressCode"
                            position={fieldPositions.addressCode}
                            onPositionChange={updateFieldPosition}
                            label="MLS / Code"
                            zoom={0.55}
                            disabled={lockedSections.address}
                            containerClassName="w-auto inline-flex items-center shrink-0"
                            className="w-auto inline-flex items-center"
                            onDelete={() =>
                              removeStandardField(
                                "addressCode",
                                "MLS / Code",
                                addressCode,
                                "Page 1 - Address",
                                fieldStyles.addressCode,
                              )
                            }
                            deleteTitle="Remove MLS / Code"
                          >
                            <StyledInput
                              fieldId="addressCode"
                              fieldLabel="MLS / Code"
                              value={addressCode}
                              onChange={(e) => setAddressCode(e.target.value)}
                              onChangeStyle={(s) =>
                                updateFieldStyle("addressCode", s)
                              }
                              inputStyle={fieldStyles.addressCode}
                              className="font-light text-[28px] h-auto min-w-[2ch] w-auto leading-[1.2] mt-0 bg-transparent text-white text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-[200] whitespace-nowrap"
                              style={{ fontFamily: "TrajanProRegular, serif" }}
                              placeholder="0000-0000"
                              wrapperClassName="w-auto shrink-0"
                            />
                          </DraggableBox>
                        )}

                        {!isFieldDeleted("roadName") && (
                          <DraggableBox
                            id="roadName"
                            position={fieldPositions.roadName}
                            onPositionChange={updateFieldPosition}
                            label="Suite #"
                            zoom={0.55}
                            disabled={lockedSections.address}
                            containerClassName="w-auto inline-flex items-center shrink-0"
                            className="w-auto inline-flex items-center"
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
                              onChangeStyle={(s) =>
                                updateFieldStyle("roadName", s)
                              }
                              inputStyle={fieldStyles.roadName}
                              className="font-light text-[28px] h-auto leading-[1.2] mt-0 bg-transparent text-white text-left min-w-[1ch] w-auto focus:outline-none border-none placeholder-gray-300 placeholder:font-[200] whitespace-nowrap"
                              style={{ fontFamily: "TrajanProRegular, serif" }}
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
                            className="w-auto inline-flex items-center"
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
                              onChangeStyle={(s) =>
                                updateFieldStyle("roadLabelBefore", s)
                              }
                              inputStyle={fieldStyles.roadLabelBefore}
                              className="font-light text-[28px] h-auto leading-[1.2] text-white bg-transparent text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-[200] whitespace-nowrap"
                              style={{ fontFamily: "TrajanProRegular, serif" }}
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
                            className="w-auto inline-flex items-center"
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
                              onChangeStyle={(s) =>
                                updateFieldStyle("roadLabelAfter", s)
                              }
                              inputStyle={fieldStyles.roadLabelAfter}
                              className="font-light text-[28px] h-auto leading-[1.2] text-white bg-transparent text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-[200] whitespace-nowrap"
                              style={{ fontFamily: "TrajanProRegular, serif" }}
                              placeholder="Road"
                              wrapperClassName="w-auto shrink-0"
                            />
                          </DraggableBox>
                        )}
                      </div>
                    )}

                    {!isFieldDeleted("cityLine") && (
                      <DraggableBox
                        id="cityLine"
                        position={fieldPositions.cityLine}
                        onPositionChange={updateFieldPosition}
                        label="City Line"
                        zoom={0.55}
                        disabled={lockedSections.address}
                        className="text-white text-[10px] w-full"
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
                        <StyledInput
                          value={cityLine}
                          onChange={(e) => setCityLine(e.target.value)}
                          onChangeStyle={(s) =>
                            updateFieldStyle("cityLine", s)
                          }
                          inputStyle={fieldStyles.cityLine}
                          className="text-white text-[16px] h-auto leading-[1.2] bg-transparent text-center w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-[200]"
                          style={{ fontFamily: "Arial, sans-serif" }}
                          placeholder="BRIGHOUSE SOUTH, RICHMOND"
                        />
                      </DraggableBox>
                    )}
                  </div>

                  {/* 4 Photos Grid (image4, image5, image6, image7) & Overlaid image8 */}
                  <div className="flex flex-col relative justify-center items-center w-full">
                    <div className=" w-[80%]">
                      {" "}
                      <div className="grid grid-cols-2 gap-3 w-full">
                        {/* LAYER 1: Outer Slot Container */}
                        <div
                          data-image-slot="true"
                          className="w-full h-[200px] bg-white place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                          onMouseEnter={() => setHoveredSlot("image4")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            if (e.altKey) return;
                            e.stopPropagation();
                            setActiveSlot("image4");
                          }}
                        >
                          {/* Canva-Style Box Indicator */}
                          <BoxIndicator isVisible={isSlotActive("image4")} />

                          {/* LAYER 2: Middle Mouse Event Container */}
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image4", e)}
                            onMouseUp={() => handleMouseUp("image4")}
                            onMouseLeave={() => handleMouseLeave("image4")}
                          >
                            {images.image4 ? (
                              <>
                                {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                                <div
                                  className="w-full h-full cursor-grab active:cursor-grabbing"
                                  onMouseDown={(e) =>
                                    handleMouseDown("image4", e)
                                  }
                                >
                                  <ImageEditor
                                    src={images.image4}
                                    scale={scale.image4}
                                    position={position.image4}
                                    rotation={rotation.image4}
                                  isProcessing={processingSlots.image4}
                                objectFit="cover"
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image4", "in")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image4", "out")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom Out"
                                  >
                                    <ZoomOut className="w-4 h-4 text-gray-700" />
                                  </button>
                                </div>

                                {/* Rotate */}
                                <button
                                  type="button"
                                  onClick={() => handleRotate("image4")}
                                  className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                  title="Rotate image"
                                >
                                  <RotateCw className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Edit Button */}
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    openImageSourceModal("image4", e)
                                  }
                                  className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Edit image"
                                >
                                  <Pencil className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Delete Button */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDelete("image4", fileInputRef4)
                                  }
                                  className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Delete image"
                                >
                                  <Trash className="w-4 h-4 text-red-500" />
                                </button>
                              </>
                            ) : (
                              <div
                                data-html2canvas-ignore="true"
                                onClick={(e) =>
                                  openImageSourceModal("image4", e)
                                }
                                className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                              >
                                Select Image
                              </div>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              ref={fileInputRef4}
                              onChange={(e) => handleImageChange("image4", e)}
                              className="hidden"
                            />
                          </div>
                        </div>

                        {/* LAYER 1: Outer Slot Container */}
                        <div
                          data-image-slot="true"
                          className="w-full h-[200px] bg-white place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                          onMouseEnter={() => setHoveredSlot("image5")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            if (e.altKey) return;
                            e.stopPropagation();
                            setActiveSlot("image5");
                          }}
                        >
                          {/* Canva-Style Box Indicator */}
                          <BoxIndicator isVisible={isSlotActive("image5")} />

                          {/* LAYER 2: Middle Mouse Event Container */}
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image5", e)}
                            onMouseUp={() => handleMouseUp("image5")}
                            onMouseLeave={() => handleMouseLeave("image5")}
                          >
                            {images.image5 ? (
                              <>
                                {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                                <div
                                  className="w-full h-full cursor-grab active:cursor-grabbing"
                                  onMouseDown={(e) =>
                                    handleMouseDown("image5", e)
                                  }
                                >
                                  <ImageEditor
                                    src={images.image5}
                                    scale={scale.image5}
                                    position={position.image5}
                                    rotation={rotation.image5}
                                  isProcessing={processingSlots.image5}
                                objectFit="cover"
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image5", "in")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image5", "out")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom Out"
                                  >
                                    <ZoomOut className="w-4 h-4 text-gray-700" />
                                  </button>
                                </div>

                                {/* Rotate */}
                                <button
                                  type="button"
                                  onClick={() => handleRotate("image5")}
                                  className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                  title="Rotate image"
                                >
                                  <RotateCw className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Edit Button */}
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    openImageSourceModal("image5", e)
                                  }
                                  className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Edit image"
                                >
                                  <Pencil className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Delete Button */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDelete("image5", fileInputRef5)
                                  }
                                  className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Delete image"
                                >
                                  <Trash className="w-4 h-4 text-red-500" />
                                </button>
                              </>
                            ) : (
                              <div
                                data-html2canvas-ignore="true"
                                onClick={(e) =>
                                  openImageSourceModal("image5", e)
                                }
                                className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                              >
                                Select Image
                              </div>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              ref={fileInputRef5}
                              onChange={(e) => handleImageChange("image5", e)}
                              className="hidden"
                            />
                          </div>
                        </div>

                        {/* LAYER 1: Outer Slot Container */}
                        <div
                          data-image-slot="true"
                          className="w-full h-[200px] bg-white place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                          onMouseEnter={() => setHoveredSlot("image6")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            if (e.altKey) return;
                            e.stopPropagation();
                            setActiveSlot("image6");
                          }}
                        >
                          {/* Canva-Style Box Indicator */}
                          <BoxIndicator isVisible={isSlotActive("image6")} />

                          {/* LAYER 2: Middle Mouse Event Container */}
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image6", e)}
                            onMouseUp={() => handleMouseUp("image6")}
                            onMouseLeave={() => handleMouseLeave("image6")}
                          >
                            {images.image6 ? (
                              <>
                                {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                                <div
                                  className="w-full h-full cursor-grab active:cursor-grabbing"
                                  onMouseDown={(e) =>
                                    handleMouseDown("image6", e)
                                  }
                                >
                                  <ImageEditor
                                    src={images.image6}
                                    scale={scale.image6}
                                    position={position.image6}
                                    rotation={rotation.image6}
                                  isProcessing={processingSlots.image6}
                                objectFit="cover"
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image6", "in")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image6", "out")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom Out"
                                  >
                                    <ZoomOut className="w-4 h-4 text-gray-700" />
                                  </button>
                                </div>

                                {/* Rotate */}
                                <button
                                  type="button"
                                  onClick={() => handleRotate("image6")}
                                  className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                  title="Rotate image"
                                >
                                  <RotateCw className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Edit Button */}
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    openImageSourceModal("image6", e)
                                  }
                                  className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Edit image"
                                >
                                  <Pencil className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Delete Button */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDelete("image6", fileInputRef6)
                                  }
                                  className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Delete image"
                                >
                                  <Trash className="w-4 h-4 text-red-500" />
                                </button>
                              </>
                            ) : (
                              <div
                                data-html2canvas-ignore="true"
                                onClick={(e) =>
                                  openImageSourceModal("image6", e)
                                }
                                className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                              >
                                Select Image
                              </div>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              ref={fileInputRef6}
                              onChange={(e) => handleImageChange("image6", e)}
                              className="hidden"
                            />
                          </div>
                        </div>

                        {/* LAYER 1: Outer Slot Container */}
                        <div
                          data-image-slot="true"
                          className="w-full h-[200px] bg-white place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                          onMouseEnter={() => setHoveredSlot("image7")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            if (e.altKey) return;
                            e.stopPropagation();
                            setActiveSlot("image7");
                          }}
                        >
                          {/* Canva-Style Box Indicator */}
                          <BoxIndicator isVisible={isSlotActive("image7")} />

                          {/* LAYER 2: Middle Mouse Event Container */}
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image7", e)}
                            onMouseUp={() => handleMouseUp("image7")}
                            onMouseLeave={() => handleMouseLeave("image7")}
                          >
                            {images.image7 ? (
                              <>
                                {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                                <div
                                  className="w-full h-full cursor-grab active:cursor-grabbing"
                                  onMouseDown={(e) =>
                                    handleMouseDown("image7", e)
                                  }
                                >
                                  <ImageEditor
                                    src={images.image7}
                                    scale={scale.image7}
                                    position={position.image7}
                                    rotation={rotation.image7}
                                  isProcessing={processingSlots.image7}
                                objectFit="cover"
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image7", "in")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image7", "out")}
                                    className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom Out"
                                  >
                                    <ZoomOut className="w-4 h-4 text-gray-700" />
                                  </button>
                                </div>

                                {/* Rotate */}
                                <button
                                  type="button"
                                  onClick={() => handleRotate("image7")}
                                  className="absolute top-4 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                  title="Rotate image"
                                >
                                  <RotateCw className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Edit Button */}
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    openImageSourceModal("image7", e)
                                  }
                                  className="absolute top-4 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Edit image"
                                >
                                  <Pencil className="w-4 h-4 text-gray-700" />
                                </button>

                                {/* Delete Button */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDelete("image7", fileInputRef7)
                                  }
                                  className="absolute top-4 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Delete image"
                                >
                                  <Trash className="w-4 h-4 text-red-500" />
                                </button>
                              </>
                            ) : (
                              <div
                                data-html2canvas-ignore="true"
                                onClick={(e) =>
                                  openImageSourceModal("image7", e)
                                }
                                className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                              >
                                Select Image
                              </div>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              ref={fileInputRef7}
                              onChange={(e) => handleImageChange("image7", e)}
                              className="hidden"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* image8 (Logo Slot Overlaid in Center) */}
                    <div className="absolute z-20">
                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        id="agentLogo1"
                        data-image-slot="true"
                        data-slot-type="logo"
                        data-logo-slot="true"
                        className={`w-[200px] h-[110px] place-self-center relative overflow-hidden group cursor-pointer z-10 transition-all ${
                          (imageSettings.image8?.showBg ?? true)
                            ? "bg-white"
                            : "bg-transparent"
                        } ${
                          (imageSettings.image8?.showBorder ?? true)
                            ? "border-[3px] border-white"
                            : "border-0"
                        } ${
                          (imageSettings.image8?.showShadow ?? true)
                            ? "shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                            : "shadow-none"
                        }`}
                        onMouseEnter={() => setHoveredSlot("image8")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image8");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image8")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image8", e)}
                          onMouseUp={() => handleMouseUp("image8")}
                          onMouseLeave={() => handleMouseLeave("image8")}
                        >
                          {images.image8 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image8", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image8}
                                  scale={scale.image8}
                                  position={position.image8}
                                  rotation={rotation.image8}
                                  isProcessing={processingSlots.image8}
                                  objectFit="contain"
                                />
                              </div>

                              {/* BG, Border & Shadow Toggles */}
                              {renderLogoStyleControls("image8")}

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image8", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image8", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image8")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image8", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image8", fileInputRef8)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) => openImageSourceModal("image8", e)}
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400 text-[11px] font-medium"
                            >
                              Select Logo
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef8}
                            onChange={(e) => handleImageChange("image8", e)}
                            className="hidden"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Property Specs Section (Bedroom, Bathroom, SqFt, Built Year) */}
                  <div
                    data-safezone-container="true"
                    className={`w-full flex items-center justify-center gap-2 rounded-lg p-1.5 border-[3.5px] border-solid border-transparent transition-all duration-150 relative group/sec ${
                      lockedSections.specs
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                    }`}
                  >
                    {/* Lock button */}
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

                    {/* Bedroom */}
                    {!isFieldDeleted("specBedroom") && (
                      <DraggableBox
                        id="specBedroom"
                        position={fieldPositions.specBedroom}
                        onPositionChange={updateFieldPosition}
                        label="Bedroom"
                        zoom={0.55}
                        className="flex items-center gap-1"
                        disabled={lockedSections.specs}
                        onDelete={() =>
                          removeStandardField(
                            "specBedroom",
                            "Bedrooms",
                            `${bedroom || "0"} BEDROOM |`,
                            "Page 1 - Property Specs",
                            fieldStyles.bedroom,
                          )
                        }
                        deleteTitle="Remove Bedrooms"
                      >
                        <div
                          className="flex items-center gap-1 text-white opacity-70 font-normal text-[14px] font-alexandria"
                          style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                        >
                          <StyledInput
                            value={bedroom}
                            onChange={(e) => setBedroom(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bedroom", s)
                            }
                            inputStyle={fieldStyles.bedroom}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-right w-[24px] focus:outline-none border-none placeholder-white"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="0"
                            wrapperClassName="w-auto"
                          />
                          <StyledInput
                            value={bedroomLabel}
                            onChange={(e) => setBedroomLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bedroomLabel", s)
                            }
                            inputStyle={fieldStyles.bedroomLabel}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-left focus:outline-none border-none placeholder-white uppercase"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="BEDROOM |"
                            wrapperClassName="w-auto"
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
                        label="Bathroom"
                        zoom={0.55}
                        className="flex items-center gap-1"
                        disabled={lockedSections.specs}
                        onDelete={() =>
                          removeStandardField(
                            "specBathroom",
                            "Bathrooms",
                            `${bathroom || "0"} BATHROOM |`,
                            "Page 1 - Property Specs",
                            fieldStyles.bathroom,
                          )
                        }
                        deleteTitle="Remove Bathrooms"
                      >
                        <div
                          className="flex items-center gap-1 text-white opacity-70 font-normal text-[14px] font-alexandria"
                          style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                        >
                          <StyledInput
                            value={bathroom}
                            onChange={(e) => setBathroom(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bathroom", s)
                            }
                            inputStyle={fieldStyles.bathroom}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-right w-[24px] focus:outline-none border-none placeholder-white"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="0"
                            wrapperClassName="w-auto"
                          />
                          <StyledInput
                            value={bathroomLabel}
                            onChange={(e) => setBathroomLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bathroomLabel", s)
                            }
                            inputStyle={fieldStyles.bathroomLabel}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-left focus:outline-none border-none placeholder-white uppercase"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="BATHROOM |"
                            wrapperClassName="w-auto"
                          />
                        </div>
                      </DraggableBox>
                    )}

                    {/* SqFt */}
                    {!isFieldDeleted("specSqft") && (
                      <DraggableBox
                        id="specSqft"
                        position={fieldPositions.specSqft}
                        onPositionChange={updateFieldPosition}
                        label="Sq Ft"
                        zoom={0.55}
                        className="flex items-center gap-1"
                        disabled={lockedSections.specs}
                        onDelete={() =>
                          removeStandardField(
                            "specSqft",
                            "Square Footage",
                            `${sqft || "000"} SQ FT |`,
                            "Page 1 - Property Specs",
                            fieldStyles.sqft,
                          )
                        }
                        deleteTitle="Remove Square Footage"
                      >
                        <div
                          className="flex items-center gap-1 text-white opacity-70 font-normal text-[14px] font-alexandria"
                          style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                        >
                          <StyledInput
                            value={sqft}
                            onChange={(e) => setSqft(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("sqft", s)}
                            inputStyle={fieldStyles.sqft}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-right w-[45px] focus:outline-none border-none placeholder-white"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="000"
                            wrapperClassName="w-auto"
                          />
                          <StyledInput
                            value={sqftLabel}
                            onChange={(e) => setSqftLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("sqftLabel", s)
                            }
                            inputStyle={fieldStyles.sqftLabel}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-left focus:outline-none border-none placeholder-white uppercase"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="SQ FT |"
                            wrapperClassName="w-auto"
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
                        label="Built"
                        zoom={0.55}
                        className="flex items-center gap-1"
                        disabled={lockedSections.specs}
                        onDelete={() =>
                          removeStandardField(
                            "specBuiltYear",
                            "Built Year",
                            `BUILT IN ${builtYear || "0000"}`,
                            "Page 1 - Property Specs",
                            fieldStyles.builtYear,
                          )
                        }
                        deleteTitle="Remove Built Year"
                      >
                        <div
                          className="flex items-center gap-1 text-white opacity-70 font-normal text-[14px] font-alexandria"
                          style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                        >
                          <StyledInput
                            value={builtYearLabel}
                            onChange={(e) => setBuiltYearLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("builtYearLabel", s)
                            }
                            inputStyle={fieldStyles.builtYearLabel}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-left focus:outline-none border-none placeholder-white uppercase"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="BUILT IN"
                            wrapperClassName="w-auto"
                          />
                          <StyledInput
                            value={builtYear}
                            onChange={(e) => setBuiltYear(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("builtYear", s)
                            }
                            inputStyle={fieldStyles.builtYear}
                            className="font-normal font-alexandria text-[14px] text-white bg-transparent text-left w-[45px] focus:outline-none border-none placeholder-white"
                            style={{ fontFamily: "var(--font-alexandria), Alexandria, sans-serif" }}
                            placeholder="0000"
                            wrapperClassName="w-auto"
                          />
                        </div>
                      </DraggableBox>
                    )}
                  </div>
                </div>
              </div>
            </SafeZoneWrapper>
          </div>

          {/* BOTTOM SHEET BANNERS (PAGE 2 | PAGE 3) */}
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

          {/* pdf-page 2 (SPREAD 2: PAGE 2 | PAGE 3) */}
          <div
            className="flex items-stretch pdf-page bg-[#8FABBA] shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
            style={{
              width: showBleed ? "17.25in" : "17in",
              height: showBleed ? "11.25in" : "11in",
              zoom: 0.55,
              margin: "0 auto",
              marginBottom: "40px",
            }}
          >

            {/* CONTAINER 1: FULL-BLEED WHITE BAND FOR PAGE 3 DETAILS */}
            <div
              className="absolute top-0 bottom-0 right-0 bg-white pointer-events-none z-0"
              style={{ width: "calc(15% - 12px)" }}
            />

            {/* CONTAINER 2: SafeZoneWrapper */}
            <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
              {/* CONTAINER 3: Inner Content Container */}
              <div className="relative w-full h-full z-10 flex gap-8 p-[20px]">

            {/* CONTAINER 1: FULL-BLEED DECORATIVE SVG 2 (SHIFTED TO BLEED CONTAINER) */}
            <div className="absolute w-[598px] h-[553px] pointer-events-none z-[5]" style={{ bottom: showBleed ? "-0.375in" : "-0.25in", right: showBleed ? "calc(-0.375in - 40px)" : "calc(-0.25in - 40px)" }}>
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 598 553"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  opacity={0.199997}
                  d="M388.997 199.373C381.354 202.156 382.96 213.399 382.216 220.02C382.198 220.173 382.248 220.31 382.356 220.426C382.468 220.532 382.617 220.584 382.772 220.559C384.112 220.373 387.378 219.833 390.612 218.655C393.972 217.432 397.301 215.519 398.395 212.596C400.236 207.701 398.277 198.394 392.104 198.763C390.927 198.835 389.898 199.045 388.997 199.373ZM221.913 267.988C218.852 269.103 216.852 272.199 217.521 276.341C218.471 282.27 224.753 285.116 225.923 285.595C226 285.627 226.082 285.628 226.156 285.6C226.194 285.587 226.23 285.566 226.261 285.538L230.696 281.647C235.112 276.295 233.863 270.532 227.951 268.212C225.79 267.361 223.676 267.347 221.913 267.988ZM379.147 217.962C379.112 217.975 379.079 217.992 379.047 218.015C378.873 218.143 378.831 218.388 378.96 218.561C379.065 218.703 379.25 218.75 379.41 218.692C379.445 218.68 379.479 218.661 379.511 218.638C379.685 218.51 379.719 218.269 379.597 218.092C379.486 217.953 379.305 217.905 379.147 217.962ZM376.858 219.304C376.797 219.326 376.739 219.357 376.686 219.397C376.384 219.621 376.318 220.045 376.542 220.347C376.726 220.595 377.045 220.684 377.32 220.584C377.38 220.561 377.437 220.531 377.492 220.491C377.794 220.267 377.86 219.843 377.636 219.541C377.452 219.293 377.133 219.204 376.858 219.304ZM379.07 219.869C379.003 219.894 378.938 219.927 378.877 219.97C378.531 220.228 378.456 220.719 378.713 221.066C378.922 221.345 379.291 221.445 379.605 221.331C379.673 221.306 379.739 221.272 379.799 221.225C380.149 220.976 380.223 220.484 379.966 220.137C379.754 219.85 379.388 219.753 379.07 219.869ZM381.3 221.422C381.266 221.434 381.233 221.451 381.203 221.474C381.03 221.602 380.99 221.853 381.118 222.027C381.224 222.168 381.409 222.215 381.568 222.158C381.604 222.145 381.637 222.127 381.669 222.103C381.843 221.975 381.878 221.734 381.749 221.56C381.649 221.415 381.461 221.363 381.3 221.422ZM379.448 222.219C379.365 222.25 379.286 222.292 379.211 222.346C378.781 222.665 378.699 223.266 379.008 223.692C379.27 224.042 379.722 224.166 380.116 224.022C380.199 223.992 380.28 223.95 380.355 223.896C380.778 223.579 380.868 222.975 380.559 222.549C380.296 222.2 379.84 222.077 379.448 222.219ZM382.114 223.322C382 223.363 381.907 223.445 381.847 223.557C381.762 223.726 381.772 223.91 381.878 224.068C384.309 227.564 386.406 229.469 391.083 231.357C393.679 232.407 396.068 232.341 397.992 231.641C401.742 230.276 403.72 226.503 401.995 223.901C399.75 220.51 398.328 218.133 394.345 219.582C393.702 219.816 392.991 220.15 392.201 220.596C391.121 221.206 390.06 221.68 389.049 222.047C386.105 223.12 383.587 223.291 382.281 223.293C382.222 223.294 382.166 223.304 382.114 223.322ZM238.879 277.53C234.002 279.306 228.459 284.676 229.862 289.938C229.889 290.035 229.956 290.108 230.052 290.147C230.131 290.184 230.208 290.185 230.282 290.158C230.298 290.152 230.316 290.144 230.334 290.135C230.53 290.025 230.724 289.937 230.918 289.867C233.563 288.904 236.338 291.174 247.122 288.936C248.823 288.583 250.316 288.163 251.615 287.689C259.509 284.816 260.166 280.028 256.165 276.93C251.524 273.324 247.992 274.446 239.157 277.433C239.065 277.464 238.972 277.497 238.879 277.53ZM459.085 198.363C454.802 199.922 455.65 205.822 456.679 211.635C458.253 220.575 464.59 226.821 468.311 225.466C468.314 225.465 468.318 225.464 468.321 225.463C468.325 225.461 468.329 225.46 468.333 225.458C471.641 224.254 481.054 224.256 483.189 224.278C483.228 224.279 483.267 224.272 483.301 224.259C483.359 224.238 483.41 224.2 483.451 224.15C483.513 224.071 483.534 223.972 483.505 223.869C482.016 218.006 488.261 206.986 471.3 200.333C465.211 197.944 461.399 197.521 459.085 198.363ZM225 287.221C224.905 287.255 224.819 287.316 224.752 287.401C224.565 287.648 224.609 287.992 224.848 288.181C225.008 288.301 225.205 288.327 225.376 288.265C225.472 288.229 225.56 288.167 225.627 288.077C225.817 287.837 225.774 287.494 225.533 287.304C225.373 287.183 225.173 287.158 225 287.221ZM227.36 286.419C227.265 286.454 227.179 286.514 227.112 286.599C226.926 286.847 226.969 287.189 227.209 287.379C227.368 287.5 227.565 287.524 227.736 287.462C227.832 287.427 227.92 287.365 227.987 287.276C228.177 287.035 228.134 286.691 227.893 286.502C227.733 286.381 227.533 286.357 227.36 286.419ZM227.022 287.976C226.895 288.023 226.779 288.105 226.691 288.221C226.447 288.538 226.501 288.999 226.822 289.251C227.034 289.412 227.304 289.445 227.536 289.361C227.66 289.316 227.773 289.236 227.861 289.125C228.109 288.798 228.048 288.338 227.728 288.088C227.522 287.926 227.254 287.893 227.022 287.976ZM224.727 288.867C224.602 288.912 224.489 288.992 224.402 289.104C224.153 289.431 224.207 289.892 224.534 290.14C224.74 290.302 225.006 290.337 225.234 290.254C225.361 290.207 225.476 290.126 225.563 290.01C225.814 289.69 225.758 289.221 225.441 288.978C225.228 288.817 224.957 288.782 224.727 288.867ZM224.19 290.894C224.096 290.928 224.011 290.988 223.943 291.073C223.753 291.313 223.8 291.664 224.04 291.854C224.197 291.97 224.397 291.993 224.569 291.93C224.664 291.896 224.75 291.836 224.818 291.75C225.008 291.51 224.964 291.166 224.724 290.976C224.564 290.856 224.363 290.831 224.19 290.894ZM226.545 290.406C226.417 290.452 226.3 290.534 226.212 290.647C225.96 290.967 226.022 291.426 226.341 291.677C226.554 291.838 226.825 291.872 227.055 291.788C227.18 291.743 227.294 291.663 227.381 291.552C227.63 291.225 227.568 290.765 227.249 290.515C227.043 290.353 226.775 290.321 226.545 290.406ZM228.351 289.787C228.255 289.822 228.169 289.882 228.102 289.967C227.922 290.212 227.965 290.556 228.205 290.746C228.36 290.867 228.558 290.892 228.729 290.83C228.825 290.795 228.912 290.733 228.976 290.645C229.167 290.404 229.123 290.061 228.883 289.871C228.727 289.748 228.526 289.723 228.351 289.787ZM226.018 292.281C225.924 292.315 225.837 292.376 225.772 292.463C225.588 292.702 225.632 293.045 225.873 293.234C226.028 293.358 226.226 293.383 226.399 293.321C226.494 293.286 226.579 293.226 226.646 293.141C226.835 292.9 226.79 292.55 226.55 292.36C226.391 292.243 226.191 292.218 226.018 292.281ZM337.114 259.863C333.158 261.304 332.968 264.17 330.876 269.181C328.353 275.207 326.612 282.706 331.229 281.026C332.314 280.631 333.751 279.728 335.612 278.179C341.099 273.612 342.715 271.867 344.162 271.341C345.292 270.93 346.319 271.26 349.002 271.568C350.604 271.751 352.335 271.407 354.131 270.754C359.005 268.98 364.343 264.922 368.778 262.951C368.897 262.899 368.97 262.782 368.971 262.651C368.97 262.513 368.889 262.404 368.763 262.352C366.22 261.393 357.375 258.41 346.2 258.692C341.848 258.8 339.037 259.164 337.114 259.863ZM371.622 261.658C371.407 261.736 371.211 261.874 371.061 262.071C370.631 262.619 370.734 263.413 371.281 263.842C371.638 264.116 372.093 264.173 372.484 264.031C372.701 263.951 372.898 263.812 373.05 263.615C373.479 263.067 373.377 262.271 372.829 261.843C372.473 261.572 372.016 261.515 371.622 261.658ZM464.521 228.132C463.776 228.404 463.028 228.733 462.287 229.127C452.312 234.431 454.176 248.766 465.627 250.88C469.03 251.506 471.665 251.337 473.755 250.576C478.705 248.775 480.596 243.654 482.347 237.901L483.017 230.534C483.026 230.399 482.96 230.285 482.846 230.221C481.515 229.467 473.03 225.035 464.521 228.132ZM486.045 221.32C485.9 221.373 485.767 221.466 485.665 221.598C485.37 221.975 485.442 222.511 485.809 222.802C486.051 222.988 486.362 223.027 486.632 222.928C486.779 222.875 486.913 222.781 487.017 222.647C487.305 222.274 487.234 221.737 486.859 221.449C486.622 221.261 486.312 221.222 486.045 221.32ZM376.555 262.159C376.338 262.238 376.142 262.375 375.99 262.569C375.565 263.124 375.664 263.911 376.218 264.338C376.573 264.615 377.027 264.672 377.421 264.529C377.636 264.45 377.831 264.313 377.983 264.12C378.41 263.566 378.311 262.777 377.762 262.349C377.408 262.071 376.95 262.015 376.555 262.159ZM370.697 265.68C370.339 265.811 370.011 266.04 369.758 266.363C369.048 267.282 369.211 268.602 370.131 269.312C370.725 269.774 371.483 269.868 372.138 269.63C372.498 269.499 372.827 269.267 373.079 268.941C373.792 268.028 373.627 266.701 372.708 265.991C372.113 265.533 371.353 265.441 370.697 265.68ZM483.189 225.524C482.929 225.619 482.691 225.785 482.509 226.019C481.993 226.688 482.114 227.647 482.784 228.163C483.212 228.498 483.766 228.566 484.245 228.391C484.506 228.297 484.745 228.13 484.93 227.896C485.444 227.226 485.324 226.267 484.655 225.751C484.222 225.418 483.667 225.35 483.189 225.524ZM487.355 224.534C487.209 224.587 487.075 224.68 486.972 224.81C486.678 225.186 486.75 225.723 487.125 226.011C487.362 226.204 487.669 226.241 487.936 226.144C488.084 226.09 488.221 225.995 488.326 225.86C488.616 225.493 488.541 224.95 488.173 224.659C487.932 224.472 487.623 224.437 487.355 224.534ZM376.086 265.885C375.726 266.017 375.398 266.247 375.147 266.572C374.437 267.491 374.606 268.809 375.518 269.521C376.112 269.98 376.874 270.074 377.53 269.835C377.889 269.705 378.216 269.475 378.468 269.15C379.184 268.228 379.015 266.911 378.096 266.201C377.506 265.74 376.743 265.646 376.086 265.885ZM492.356 224.885C492.209 224.938 492.074 225.031 491.971 225.161C491.684 225.535 491.748 226.074 492.124 226.362C492.365 226.552 492.674 226.59 492.94 226.493C493.087 226.439 493.222 226.344 493.325 226.211C493.619 225.834 493.55 225.305 493.172 225.009C492.936 224.822 492.624 224.787 492.356 224.885ZM369.084 270.14C369.075 270.144 369.066 270.147 369.057 270.152C367.207 270.904 357.792 274.72 350.134 277.508C349.171 277.857 348.236 278.192 347.348 278.502C347.303 278.517 347.259 278.533 347.214 278.549C338.54 281.707 333.84 296.031 341.008 309.008C345.149 316.517 353.192 319.013 359.647 316.663C364.402 314.933 368.296 310.573 369.133 303.651C370.447 292.802 372.784 280.952 369.489 270.353C369.466 270.264 369.408 270.195 369.319 270.154C369.239 270.117 369.164 270.11 369.084 270.14ZM488.622 227.996C488.361 228.091 488.122 228.259 487.939 228.497C487.414 229.162 487.542 230.118 488.204 230.636C488.637 230.971 489.194 231.041 489.672 230.866C489.932 230.772 490.169 230.605 490.351 230.369C490.865 229.7 490.745 228.741 490.076 228.226C489.65 227.891 489.099 227.823 488.622 227.996ZM380.154 268.668C379.937 268.747 379.739 268.888 379.586 269.085C379.157 269.633 379.258 270.428 379.814 270.855C380.167 271.127 380.624 271.184 381.017 271.04C381.232 270.963 381.428 270.824 381.576 270.629C382.004 270.082 381.903 269.286 381.355 268.857C381.003 268.581 380.548 268.525 380.154 268.668ZM485.501 230.966C485.356 231.019 485.223 231.112 485.121 231.245C484.832 231.619 484.899 232.157 485.272 232.446C485.514 232.633 485.825 232.671 486.093 232.574C486.239 232.521 486.372 232.426 486.473 232.295C486.762 231.921 486.696 231.381 486.321 231.093C486.081 230.907 485.769 230.869 485.501 230.966ZM374.693 272.279C374.477 272.358 374.279 272.498 374.128 272.695C373.699 273.243 373.801 274.038 374.348 274.467C374.705 274.738 375.161 274.792 375.554 274.65C375.769 274.571 375.965 274.434 376.118 274.239C376.547 273.692 376.445 272.897 375.898 272.467C375.54 272.193 375.085 272.136 374.693 272.279ZM491.366 230.774C491.219 230.827 491.085 230.921 490.982 231.053C490.695 231.428 490.76 231.966 491.135 232.255C491.376 232.441 491.687 232.478 491.955 232.381C492.101 232.328 492.235 232.235 492.336 232.102C492.631 231.726 492.559 231.189 492.184 230.901C491.947 230.714 491.635 230.675 491.366 230.774ZM383.024 274.924C382.954 274.949 382.9 274.996 382.864 275.064C374 290.236 366.847 295.802 381.244 310.674C386.402 316.002 390.07 317.521 392.53 316.627C396.11 315.323 397.123 308.899 396.43 301.664C395.046 287.079 385.213 276.812 383.369 274.994C383.294 274.924 383.202 274.892 383.099 274.905C383.073 274.909 383.046 274.915 383.024 274.924ZM266.658 324.592C262.76 326.011 263.535 331.376 264.468 336.662C265.905 344.801 271.665 350.484 275.056 349.25C275.058 349.25 275.06 349.249 275.062 349.248C275.066 349.247 275.07 349.245 275.074 349.244C278.086 348.148 286.643 348.15 288.589 348.167C288.626 348.166 288.661 348.16 288.692 348.149C288.742 348.131 288.786 348.098 288.824 348.049C288.88 347.98 288.904 347.889 288.877 347.793C287.517 342.462 293.199 332.431 277.773 326.386C272.232 324.213 268.763 323.827 266.658 324.592ZM299.66 313.282C287.876 317.572 288.601 328.7 291.365 335.236C293.717 340.801 294.077 346.007 294.132 347.569C294.137 347.674 294.186 347.763 294.276 347.811C294.353 347.856 294.433 347.868 294.509 347.839C294.527 347.833 294.546 347.824 294.563 347.813L307.353 340.987C324.136 332.463 312.849 308.943 300.349 313.045C300.114 313.121 299.885 313.201 299.66 313.282ZM291.181 345.474C291.048 345.522 290.927 345.607 290.834 345.727C290.574 346.066 290.631 346.56 290.971 346.82C291.192 346.992 291.474 347.026 291.716 346.938C291.85 346.889 291.97 346.803 292.063 346.683C292.33 346.341 292.268 345.857 291.926 345.59C291.706 345.421 291.424 345.386 291.181 345.474ZM288.59 349.3C288.352 349.386 288.134 349.54 287.967 349.756C287.502 350.358 287.608 351.233 288.22 351.705C288.61 352.006 289.115 352.068 289.551 351.91C289.788 351.824 290.004 351.672 290.17 351.459C290.635 350.849 290.528 349.974 289.919 349.512C289.528 349.205 289.024 349.142 288.59 349.3ZM292.373 348.402C292.241 348.45 292.121 348.534 292.029 348.653C291.762 348.995 291.827 349.486 292.166 349.746C292.387 349.918 292.669 349.953 292.911 349.864C293.045 349.815 293.167 349.73 293.259 349.609C293.518 349.269 293.461 348.777 293.122 348.516C292.902 348.348 292.618 348.313 292.373 348.402ZM296.931 348.715C296.798 348.764 296.676 348.85 296.583 348.971C296.316 349.311 296.381 349.803 296.72 350.063C296.941 350.235 297.22 350.27 297.463 350.183C297.596 350.133 297.718 350.047 297.813 349.926C298.073 349.587 298.015 349.093 297.677 348.834C297.456 348.661 297.174 348.627 296.931 348.715ZM293.531 351.552C293.292 351.639 293.075 351.791 292.907 352.005C292.434 352.61 292.547 353.483 293.152 353.956C293.542 354.258 294.048 354.32 294.483 354.161C294.72 354.076 294.936 353.924 295.102 353.711C295.574 353.098 295.46 352.226 294.858 351.76C294.467 351.454 293.965 351.394 293.531 351.552ZM307.441 347.359C304.064 348.589 300.96 350.344 297.066 352.492C296.984 352.537 296.933 352.621 296.918 352.715C296.905 352.811 296.939 352.904 297.011 352.968C301.171 356.798 306.802 365.861 312.271 366.222C313.846 366.324 315.611 365.984 317.362 365.347C321.129 363.975 324.827 361.228 326.408 358.546C329.491 353.319 330.374 345.166 318.951 345.391C314.221 345.475 310.704 346.172 307.441 347.359ZM290.692 354.252C290.56 354.3 290.439 354.384 290.348 354.503C290.081 354.846 290.146 355.336 290.485 355.596C290.701 355.77 290.981 355.805 291.226 355.717C291.36 355.668 291.482 355.581 291.578 355.459C291.838 355.12 291.773 354.629 291.434 354.369C291.218 354.198 290.934 354.163 290.692 354.252ZM296.033 354.076C295.898 354.125 295.775 354.211 295.68 354.333C295.418 354.665 295.475 355.159 295.816 355.426C296.036 355.594 296.32 355.626 296.566 355.537C296.699 355.489 296.821 355.405 296.916 355.287C297.177 354.948 297.112 354.457 296.77 354.19C296.551 354.023 296.274 353.988 296.033 354.076ZM294.169 356.901C294.134 356.914 294.102 356.933 294.073 356.958C292.494 358.357 279.653 370.244 289.472 378.549C293.322 381.804 296.769 382.168 299.55 381.156C304.32 379.42 307.129 373.628 306.635 371.406C304.879 363.559 300.908 360.493 294.409 356.917C294.333 356.878 294.246 356.873 294.169 356.901ZM251.204 417.375C247.881 418.584 244.456 422.1 236.191 428.565C221.174 440.323 234.922 450.813 250.844 454.654C256.628 456.049 260.986 455.8 264.434 454.545C270.478 452.345 273.725 447.055 276.94 442.129C279.787 437.779 285.396 433.975 289.759 431.481C297.822 426.866 295.596 426.2 289.669 424.824C280.325 422.668 270.89 421.761 261.739 418.679C256.569 416.938 253.921 416.386 251.204 417.375ZM370.024 389.274C363.57 391.624 357.775 396.912 359.996 403.283C365.734 419.716 384.581 410.995 396.012 409.112C396.064 409.103 396.113 409.09 396.162 409.073C396.333 409.011 396.471 408.892 396.557 408.726C396.675 408.511 396.688 408.278 396.59 408.052C394.862 404.113 387.555 388.812 378.052 388.012C375.633 387.807 372.769 388.275 370.024 389.274ZM305.475 414.003C304.954 414.192 304.48 414.526 304.116 414.996C303.083 416.327 303.333 418.243 304.66 419.27C305.516 419.939 306.619 420.072 307.569 419.726C308.09 419.536 308.565 419.203 308.93 418.736C309.962 417.405 309.713 415.489 308.393 414.459C307.532 413.792 306.427 413.657 305.475 414.003ZM297.399 419.685C296.995 419.833 296.627 420.09 296.344 420.452C295.544 421.485 295.734 422.967 296.767 423.767C297.43 424.285 298.285 424.39 299.022 424.12C299.425 423.974 299.793 423.716 300.076 423.353C300.875 422.32 300.687 420.838 299.66 420.037C298.993 419.52 298.137 419.417 297.399 419.685ZM303.799 423.164C303.279 423.353 302.804 423.687 302.441 424.157C301.408 425.488 301.647 427.4 302.978 428.433C303.835 429.096 304.937 429.231 305.888 428.885C306.41 428.695 306.886 428.361 307.251 427.89C308.287 426.566 308.039 424.65 306.71 423.624C305.855 422.954 304.751 422.817 303.799 423.164ZM298.559 429.549C298.155 429.695 297.787 429.954 297.504 430.32C296.705 431.353 296.894 432.835 297.919 433.636C298.586 434.151 299.439 434.256 300.175 433.988C300.58 433.841 300.95 433.58 301.234 433.213C302.035 432.187 301.844 430.698 300.817 429.896C300.152 429.385 299.296 429.28 298.559 429.549ZM312.351 427.044C311.831 427.234 311.356 427.567 310.993 428.037C309.96 429.368 310.199 431.28 311.529 432.313C312.388 432.98 313.486 433.114 314.435 432.768C314.958 432.579 315.436 432.243 315.803 431.769C316.837 430.439 316.59 428.529 315.269 427.501C314.409 426.833 313.303 426.698 312.351 427.044ZM304.434 433.984C304.267 434.045 304.109 434.139 303.967 434.266C297.209 440.316 289.903 447.121 286.143 455.441C282.482 463.52 281.059 473.822 281.918 482.64C283.112 494.909 299.955 500.406 308.4 498.458C308.808 498.364 309.222 498.239 309.646 498.085C317.999 495.045 329.026 480.906 327.675 476.853C326.249 472.599 330.567 454.848 318.926 448.331C310.667 443.707 307.421 437.84 306.235 434.803C306.058 434.362 305.709 434.056 305.236 433.944C304.957 433.877 304.684 433.893 304.434 433.984ZM314.824 435.554C314.42 435.702 314.05 435.963 313.767 436.329C312.965 437.356 313.154 438.838 314.187 439.636C314.85 440.155 315.705 440.262 316.444 439.994C316.846 439.847 317.214 439.588 317.496 439.224C318.294 438.19 318.106 436.708 317.08 435.907C316.413 435.391 315.561 435.287 314.824 435.554ZM398.788 408.959C398.685 408.996 398.589 409.062 398.517 409.155C398.31 409.417 398.353 409.802 398.625 410.012C398.796 410.147 399.016 410.172 399.205 410.104C399.308 410.065 399.404 410 399.476 409.906C399.687 409.634 399.637 409.253 399.368 409.049C399.198 408.915 398.977 408.889 398.788 408.959ZM401.177 410.04C400.922 410.133 400.689 410.296 400.509 410.527C400.003 411.176 400.119 412.121 400.776 412.625C401.194 412.951 401.736 413.016 402.204 412.846C402.46 412.752 402.695 412.588 402.873 412.359C403.38 411.709 403.256 410.767 402.607 410.261C402.184 409.935 401.643 409.87 401.177 410.04ZM397.691 412.028C397.483 412.103 397.292 412.238 397.146 412.428C396.733 412.954 396.832 413.717 397.358 414.129C397.703 414.395 398.141 414.449 398.52 414.311C398.725 414.235 398.914 414.104 399.06 413.918C399.469 413.385 399.371 412.621 398.845 412.209C398.503 411.945 398.067 411.891 397.691 412.028ZM394.512 413.656C394.407 413.694 394.311 413.761 394.238 413.852C394.031 414.116 394.083 414.505 394.354 414.709C394.522 414.841 394.739 414.868 394.927 414.8C395.033 414.762 395.128 414.693 395.202 414.596C395.408 414.333 395.359 413.952 395.096 413.745C394.926 413.611 394.703 413.586 394.512 413.656ZM397.705 415.827C397.525 415.893 397.362 416.009 397.236 416.173C396.876 416.639 396.962 417.301 397.418 417.657C397.717 417.889 398.098 417.936 398.428 417.816C398.611 417.749 398.778 417.633 398.907 417.466C399.263 417.01 399.177 416.348 398.718 415.985C398.419 415.756 398.035 415.708 397.705 415.827ZM535.491 149.267C535.664 148.487 535.907 147.362 536.595 146.157C536.932 145.561 537.412 145.085 538.007 144.77C537.42 146.297 536.528 147.813 535.491 149.267ZM566.577 123.013C566.459 123.048 566.338 123.076 566.216 123.096C566.623 122.94 566.889 122.704 567.059 122.43C567.773 122.219 568.486 122.049 569.201 121.928C568.483 122.197 567.798 122.577 567.161 122.825C567.044 122.846 566.927 122.878 566.812 122.92C566.755 122.941 566.698 122.964 566.642 122.99L566.577 123.013ZM345.59 114.997C345.482 114.474 345.365 113.953 345.248 113.426C345.585 114.02 345.638 114.547 345.59 114.997ZM0 157.801C11.6538 190.807 43.5659 214.726 74.7688 228.092C79.0194 229.906 83.2838 231.692 87.5501 233.461C122.958 248.111 160.119 261.838 190.297 286.128C195.722 290.248 200.953 294.578 206.038 299.067C205.55 299.742 205.128 300.467 204.797 301.216C202.031 302.428 199.178 303.587 196.265 304.647C188.549 307.454 180.41 309.577 172.322 310.204C172.502 309.6 171.287 308.37 172.579 306.676C172.839 306.336 173.227 306.056 173.738 305.846L173.765 305.697L173.59 305.574C173.142 305.527 172.535 305.521 172.009 305.712C171.471 305.909 171.019 306.311 170.919 307.092C170.916 306.97 170.91 306.843 170.914 306.719L170.924 306.658C170.956 306.475 170.963 306.293 170.949 306.119C171.179 304.215 172.334 301.674 169.214 300.165C168.092 299.621 167.145 299.555 166.436 299.814C165.457 300.17 164.93 301.144 165.017 302.33C164.714 302.383 164.424 302.455 164.167 302.549C163.911 302.642 163.687 302.756 163.516 302.892C162.404 303.762 161.394 306.455 162.818 307.854C163.851 308.857 165.294 309.727 166.689 310.085C167.222 310.225 167.778 310.275 168.333 310.277L168.252 310.388C164.062 310.445 159.906 310.056 155.858 309.114C146.826 306.984 137.608 310.665 125.872 306.646C121.748 305.244 117.455 303.672 113.225 302.61C115.222 306.215 121.837 307.553 125.542 308.072C128.547 308.48 131.536 309.073 134.504 309.739C140.236 310.982 148.717 314.463 154.614 312.732C154.89 312.73 155.237 312.719 155.549 312.703C171.492 311.803 188.815 312.703 204.129 307.318C204.352 308.199 204.73 309.082 205.283 309.949C208.063 314.287 213.424 314.731 217.506 313.245C218.386 312.925 219.206 312.515 219.929 312.035C229.52 321.46 238.661 331.352 247.686 341.375C253.292 347.608 258.605 354.023 263.79 360.49C263.014 365.644 266.109 371.167 272.609 372.367C272.843 372.404 273.069 372.444 273.286 372.48C276.655 376.761 280.017 381.02 283.421 385.239C282.535 385.293 281.687 385.292 280.908 385.192C279.872 385.065 278.826 385.229 277.79 385.606C273.51 387.162 269.393 392.37 266.829 395.832C263.655 400.136 260.534 413.284 275.146 416.754C281.642 418.298 284.414 418.229 286.106 417.613C286.889 417.328 287.441 416.926 288.023 416.512C288.606 416.098 289.222 415.67 290.134 415.338C290.763 415.11 291.533 414.926 292.532 414.823L304.51 412.715C304.538 412.711 304.564 412.705 304.589 412.696C304.683 412.662 304.755 412.589 304.798 412.496C304.851 412.371 304.844 412.243 304.773 412.138C304.282 411.371 303.345 409.737 302.648 407.421C307.298 412.305 312.164 416.996 317.328 421.431C317.185 421.916 317.316 422.431 317.68 422.804C320.28 425.464 324.938 430.909 327.159 437.704C330.345 447.421 327.817 465.404 347.607 464.002C350.462 463.802 352.992 463.266 355.194 462.464C361.874 460.033 365.549 455.164 366.195 449.86C383.787 456.226 402.378 459.758 421.09 461.465C451.215 464.943 478.554 477.912 500.743 498.5C517.243 513.953 530.455 532.383 541.834 551.856L557.418 546.183C545.087 524.21 529.95 503.781 510.847 487.21C501.192 478.934 490.721 471.999 479.603 466.467C452.115 441.859 447.754 433.149 449.326 424.712C450.159 425.297 451.159 426.075 452.101 427.226C452.764 428.037 453.154 428.997 453.199 430.041C453.207 430.153 453.323 430.224 453.493 430.22C453.552 430.218 453.61 430.208 453.663 430.188C453.755 430.155 453.832 430.097 453.863 430.028C454.487 428.691 454.601 427.637 454.435 426.801C455.424 427.321 456.449 427.74 457.514 427.997C460.302 428.663 463.649 428.49 466.398 427.677C466.486 427.65 466.575 427.622 466.66 427.59C470.253 426.283 470.909 420.808 469.799 418.303C469.445 417.511 468.651 416.673 467.691 415.922C469.85 412.459 468.229 408.407 462.308 408.194C460.988 408.147 459.907 408.314 459.014 408.639C455.259 410.005 454.819 414.178 453.71 417.053C453.531 417.346 453.372 417.673 453.256 418.025L453.219 418.145C453.096 418.37 452.978 418.584 452.851 418.793C453.38 417.401 453.035 416.319 452.34 415.487C454.714 408.87 457.099 400.047 454.638 384.632C453.799 379.299 452.742 373.459 450.788 368.425C450.161 373.745 451.45 379.975 453.228 384.991C463.182 413.196 423.687 417.063 467.346 461.038C451.738 454.945 430.722 433.881 426.021 415.675C431.436 411.835 430.512 402.568 424.609 399.576C424.573 396.252 424.663 392.931 424.86 389.62C427.765 383.275 430.422 376.833 433.563 370.599C435.948 365.855 441.423 355.001 446.486 352.774C449.828 351.305 453.145 349.772 456.478 348.257C465.851 343.948 473.442 336.689 481.643 330.595C485.32 327.853 489.178 324.376 491.534 320.402C487.952 323.428 484.551 326.771 481.134 329.98C474.98 335.738 467.409 339.488 460.17 343.698C460.064 343.606 459.955 343.532 459.842 343.466C460.318 343.139 460.747 342.77 461.121 342.34C462.109 341.197 462.85 339.581 463.142 338.096C463.549 336.03 461.059 334.301 459.582 334.21C459.234 334.186 458.817 334.273 458.381 334.432C457.851 334.625 457.294 334.923 456.804 335.254C455.7 334.501 454.658 334.356 453.876 334.64C452.906 334.993 452.334 336.01 452.534 337.355C452.922 340.013 452.62 339.764 452.389 340.63C452.276 341.039 452.641 341.347 453.142 341.605C452.701 341.782 452.306 342.064 452.015 342.317C451.958 342.362 451.924 342.448 451.935 342.526L452.05 342.639C452.625 342.511 453.127 342.525 453.555 342.671C455.741 343.384 455.348 345.266 455.93 345.608C456.012 345.663 456.122 345.653 456.262 345.602C456.452 345.532 456.697 345.389 457.006 345.225C457.317 345.061 457.696 344.872 458.145 344.709C458.349 344.635 458.568 344.566 458.8 344.507C457.696 345.17 456.608 345.836 455.533 346.536C452.495 348.499 449.324 350.257 446.024 351.751C439.084 354.921 429.013 373.969 425.73 380.508C426.627 373.67 428.065 366.881 430.106 360.181C435.864 341.726 445.607 324.961 456.225 308.915C457.461 308.504 458.691 308.076 459.916 307.63C468.247 304.598 476.315 300.747 483.907 296.219C490.277 292.401 496.62 287.969 501.835 282.547C502.661 283.29 503.88 284.356 504.897 286.05C505.428 286.95 505.679 287.953 505.577 288.994C505.568 289.103 505.674 289.194 505.844 289.214C505.927 289.222 506.012 289.212 506.081 289.186C506.149 289.162 506.204 289.123 506.234 289.072C507.051 287.845 507.312 286.811 507.264 285.964C508.166 286.623 509.122 287.188 510.14 287.586C512.802 288.648 516.146 288.957 518.982 288.545C519.293 288.501 519.589 288.426 519.869 288.324C523.15 287.13 524.386 282.247 523.693 279.764C523.452 278.921 522.79 277.979 521.947 277.095C524.586 273.989 523.555 269.745 517.734 268.681C516.022 268.371 514.671 268.486 513.576 268.884C510.34 270.062 509.351 273.724 507.955 276.206C507.728 276.476 507.528 276.778 507.357 277.118L507.299 277.229C507.152 277.429 507.003 277.623 506.846 277.818C507.245 277.101 507.368 276.428 507.303 275.824C507.573 275.424 507.835 275.019 508.087 274.616C509.475 272.602 510.918 270.624 512.412 268.677L520.491 257.651C523.289 253.833 528.879 245.645 533.626 243.917C533.734 243.878 533.842 243.842 533.951 243.809C533.955 243.807 533.959 243.806 533.963 243.804C535.67 243.184 541.578 237.694 542.985 236.326C545.905 233.476 550.591 229.585 551.593 225.409C548.906 229.145 545.588 232.425 542.306 235.627C541.286 236.635 534.736 242.805 533.776 243.285C533.535 243.342 533.298 243.413 533.064 243.499C532.209 243.81 531.408 244.292 530.664 244.801C529.362 245.683 528.162 246.691 527.005 247.748C518.506 255.403 512.608 264.126 506.995 273.946C506.915 274.088 506.835 274.223 506.753 274.36C506.14 273.416 505.137 272.696 504.347 272.233C504.244 272.174 504.092 272.16 503.96 272.207C503.946 272.212 503.933 272.218 503.92 272.225C503.781 272.292 503.731 272.4 503.792 272.5C504.377 273.437 504.666 274.343 504.683 275.195C504.775 279.55 501.174 280.013 500.914 281.274C500.892 281.413 500.934 281.552 501.04 281.709C490.707 292.247 473.974 299.335 460.86 304.108C460.221 304.341 459.594 304.567 458.974 304.788C468.726 290.241 478.939 275.484 487.846 260.075C490.605 261.351 493.104 261.315 495.244 260.537C500.485 258.628 503.57 252.264 503.029 249.825C502.07 245.532 500.509 242.542 498.304 240.138C498.72 239.244 499.129 238.345 499.533 237.439C502.621 240.859 505.951 243.906 509.225 244.119C510.956 244.232 512.897 243.858 514.822 243.158C518.962 241.651 523.025 238.632 524.761 235.689C528.153 229.943 529.119 220.983 516.566 221.219C512.045 221.307 508.532 221.9 505.333 222.909C506.44 219.716 507.459 216.489 508.357 213.216C513.503 208.3 514.063 201.43 511.993 195.721C512.083 195.117 512.164 194.509 512.239 193.91C512.772 189.701 513.07 185.546 513.169 181.422C518.106 173.465 522.629 164.842 529.268 158.223C533.083 154.444 538.369 148.702 539.731 143.073C541.701 134.923 538.616 136.512 545.942 133.372C551.533 130.977 557.243 126.712 562.861 124.056C562.905 124.513 562.925 125.061 562.83 125.675C562.757 126.191 562.537 126.663 562.157 127.029L562.195 127.203L562.391 127.27C562.464 127.248 562.533 127.225 562.6 127.2C563.183 126.988 563.551 126.7 563.779 126.399C563.917 126.936 564.115 127.458 564.381 127.942C565.075 129.199 566.274 130.386 567.503 131.137C568.209 131.565 569.025 131.532 569.781 131.257C570.853 130.867 571.799 129.986 572.129 129.234C572.308 128.827 572.35 128.248 572.307 127.635C572.495 127.601 572.675 127.552 572.844 127.491C574.48 126.895 575.101 125.084 573.355 123.027C572.735 122.29 572.111 121.897 571.499 121.72C571.914 121.716 572.32 121.731 572.726 121.771C576.548 122.129 579.008 121.503 581.276 120.677C581.791 120.489 582.296 120.292 582.805 120.094C583.329 119.888 583.856 119.682 584.404 119.483C585.737 118.997 587.179 118.561 588.956 118.32C591.715 117.944 594.609 117.486 597.307 116.83C594.73 115.957 591.281 116.706 588.77 117.539C584.085 119.106 579.178 119.545 574.261 119.646C572.475 119.667 570.051 120.272 567.287 121.196C567.252 120.809 567.14 120.434 567.03 120.132L566.866 119.995L566.727 120.062C566.658 120.61 566.476 121.051 566.215 121.391C566.135 121.485 566.06 121.57 565.985 121.654C565.796 121.721 565.607 121.789 565.416 121.858C564.894 122.048 564.362 122.249 563.828 122.456C563.455 122.444 563.144 122.404 562.936 122.479C562.891 122.496 562.852 122.517 562.817 122.546C562.734 122.609 562.713 122.731 562.714 122.894C555.63 125.717 547.594 129.641 542.588 131.463C542.434 131.519 542.281 131.573 542.132 131.625C544.241 124.64 546.273 117.577 548.998 110.808C549.753 109.138 560.236 97.5873 559.5 93.2119C558.795 95.7782 555.621 100.197 554.066 102.427C553.253 103.597 548.926 109.716 548.482 110.555C545.132 117.984 540.949 125.055 539.595 133.218C539.177 135.834 538.846 138.467 538.792 141.123C538.768 142.176 538.544 143.244 538.176 144.317L538.024 144.234C537.326 144.177 536.766 144.251 536.313 144.399C536.403 143.616 536.414 142.836 536.305 142.068C536.024 140.017 535.025 137.786 533.75 136.144C532.513 134.541 530.163 134.558 528.376 135.209C527.612 135.486 526.952 135.879 526.524 136.31C525.778 137.064 525.283 138.663 525.09 140.129C524.858 140.189 524.636 140.257 524.427 140.334C521.071 141.556 520.741 144.71 523.409 146.428C526.504 148.427 525.972 148.514 526.662 149.536C526.968 149.995 527.554 149.922 528.227 149.677C528.267 149.663 528.306 149.648 528.346 149.633C528.129 150.25 528.07 150.916 528.065 151.44C528.06 151.54 528.119 151.657 528.212 151.713C528.27 151.755 528.327 151.767 528.371 151.751C528.394 151.742 528.415 151.725 528.429 151.699C528.815 150.988 529.286 150.49 529.815 150.175C530.098 150.007 530.37 149.879 530.628 149.785C532.554 149.084 533.822 150.23 534.641 150.385C532.592 152.983 530.143 155.31 528.157 157.005C522.15 162.136 517.419 168.843 513.198 175.651C512.862 153.946 507.628 133.176 503.569 111.824C503.739 111.305 503.959 110.744 504.264 110.167C504.672 109.407 505.277 108.803 506.047 108.433C506.131 108.395 506.152 108.273 506.093 108.155C506.038 108.028 505.924 107.939 505.825 107.935C505.03 107.898 504.392 107.996 503.884 108.181C503.618 108.278 503.387 108.398 503.188 108.535C503.27 107.617 503.261 106.697 503.109 105.807C502.894 104.522 502.433 103.188 501.807 101.939C501.345 99.1213 500.918 96.2899 500.534 93.4437C496.725 61.3196 517.127 37.076 515.486 7.52496C512.352 28.1259 502.522 46.9865 499.621 67.5757C498.434 76.2164 498.066 84.9337 498.831 93.6303C499.012 95.2705 499.203 96.9145 499.39 98.5517C497.941 97.4429 495.797 97.547 494.072 98.1746C493.123 98.5203 492.3 99.0241 491.79 99.5721C491.295 100.095 490.912 100.969 490.647 101.946C489.786 101.805 488.977 101.871 488.28 102.126C486.28 102.852 485.208 105.124 486.502 108.513C488.519 113.833 492.847 112.315 495.993 112.215C496.277 112.258 496.576 112.272 496.893 112.246L497.005 112.239C497.207 112.254 497.403 112.281 497.601 112.306C497.243 112.321 496.929 112.382 496.653 112.482C494.961 113.099 494.71 115.17 494.731 116.461C494.731 116.575 494.8 116.696 494.906 116.763C494.97 116.811 495.033 116.825 495.081 116.807C495.11 116.797 495.135 116.774 495.15 116.74C495.565 115.928 496.085 115.339 496.682 114.959C497.042 114.731 497.386 114.563 497.716 114.443C499.268 113.878 500.464 114.398 501.353 114.768C504.315 139.025 507.155 163.147 506.336 187.712C503.407 185.448 499.81 184.465 496.123 185.676C495.863 185.761 495.608 185.849 495.359 185.94C482.409 190.653 483.203 202.883 486.243 210.07C488.828 216.187 489.226 221.901 489.281 223.619C489.289 223.731 489.342 223.834 489.443 223.886C489.532 223.938 489.623 223.947 489.712 223.914C489.727 223.909 489.742 223.903 489.757 223.895L502.655 217.005C501.997 219.66 501.258 222.27 500.433 224.847C497.951 226.011 495.429 227.42 492.51 229.037C492.413 229.088 492.362 229.172 492.344 229.277C492.335 229.387 492.368 229.48 492.446 229.558C493.82 230.82 495.34 232.6 496.956 234.485C496.518 235.566 496.074 236.633 495.613 237.698C493.885 236.361 491.88 235.157 489.589 233.903C489.502 233.853 489.408 233.849 489.322 233.88C489.285 233.893 489.251 233.912 489.218 233.939C487.478 235.479 473.368 248.545 484.164 257.671C484.457 257.914 484.745 258.144 485.027 258.36C475.604 274.347 464.123 289.41 452.95 304.598C431.14 334.306 415.72 361.345 415.688 398.899C413.48 388.124 413.414 377.002 415.649 365.949C419.405 349.413 420.728 332.245 417.074 315.568C414.546 304.069 409.838 293.959 404.217 284.345C408.138 277.99 406.669 270.414 395.204 259.917C390.491 255.602 387.026 254.015 384.481 253.816C382.828 251.203 381.206 248.562 379.652 245.864C378.702 244.218 377.763 242.578 376.828 240.928C378.16 241.312 379.625 241.29 380.927 240.817C382.583 240.214 383.975 238.879 384.499 236.715C386.061 230.272 381.051 226.547 379.607 225.628C379.473 225.547 379.314 225.534 379.176 225.585C379.096 225.613 379.025 225.663 378.967 225.73C377.076 228.002 373.88 230.879 372.894 233.841C371.995 232.177 371.11 230.508 370.24 228.834C372.943 227.295 375.7 224.626 377.47 223.232C377.587 223.148 377.649 223.029 377.655 222.888C377.667 222.744 377.623 222.622 377.528 222.518C376.139 221.032 371.047 216.032 366.485 217.284C367.12 216.588 367.729 215.86 368.308 215.12C370.739 216.601 373.611 217.382 376.327 218.41C376.44 218.448 376.555 218.448 376.664 218.409C376.688 218.4 376.714 218.388 376.738 218.374C376.874 218.301 376.956 218.189 376.984 218.04C377.377 216.004 378.481 208.993 375.838 204.961C375.524 204.48 375.157 204.01 374.743 203.565C376.832 198.594 378.495 193.387 380.385 188.514C380.454 188.342 380.523 188.153 380.572 187.997C382.639 184.976 382.229 179.544 382.58 176.071C382.752 174.279 382.962 172.481 383.287 170.706C383.674 168.517 384.133 164.532 382.468 162.738C382.283 165.327 382.381 168.041 382.419 170.63C382.531 177.998 378.757 182.538 378.301 188.032C377.873 193.042 376.06 197.88 373.517 202.396C370.868 200.177 367.29 198.803 364.953 199.653C363.892 200.039 363.088 200.882 362.74 202.312C361.61 207.007 362.863 210.067 365.806 213.134C365.136 213.915 364.459 214.677 363.772 215.415C355.346 196.231 352.285 181.321 350.487 164.432L350.53 164.417C350.534 164.415 350.537 164.415 350.541 164.413C351.098 164.21 350.908 162.35 352.127 160.196C352.507 159.535 353.047 159.021 353.744 158.718C353.813 158.685 353.832 158.58 353.786 158.475C353.744 158.359 353.643 158.282 353.557 158.272C352.862 158.223 352.301 158.297 351.849 158.444C351.94 157.662 351.947 156.876 351.841 156.115C351.564 154.053 350.56 151.832 349.285 150.191L349.207 150.088C348.849 145.495 348.503 140.668 348.099 135.52C347.884 132.775 347.663 130.04 347.418 127.305C347.113 123.933 346.645 120.496 345.996 117.053C346.539 117.133 347.316 117.249 348.168 117.666C348.643 117.893 349.024 118.243 349.267 118.71C349.289 118.751 349.343 118.768 349.405 118.745C349.415 118.741 349.426 118.736 349.437 118.729C349.514 118.694 349.563 118.626 349.566 118.568C349.566 117.826 349.389 117.319 349.135 116.979C349.698 117.003 350.257 116.97 350.797 116.864C351.144 116.792 351.495 116.69 351.844 116.563C352.913 116.174 353.96 115.549 354.773 114.829C356.266 113.503 355.391 110.761 354.33 109.842C353.997 109.555 353.455 109.345 352.857 109.204C353.095 107.247 351.622 105.784 349.071 106.713C348.972 106.748 348.873 106.788 348.77 106.831C345.581 108.179 346.601 110.779 346.732 112.688C346.716 112.866 346.716 113.046 346.735 113.234L346.742 113.297C346.738 113.421 346.728 113.548 346.714 113.667C346.628 112.515 345.749 112.14 344.93 112.039C341.241 96.6385 333.834 81.6209 321.439 72.114C328.946 81.0827 334.815 90.9324 338.674 102.004C342 111.588 344.628 125.311 346.074 135.718C346.619 140.105 346.97 144.522 347.233 148.947C346.15 148.717 344.932 148.881 343.903 149.256C343.142 149.533 342.485 149.924 342.06 150.357C341.311 151.103 340.819 152.709 340.624 154.167C340.395 154.227 340.178 154.295 339.973 154.37C336.608 155.594 336.274 158.755 338.944 160.473C342.036 162.465 341.512 162.551 342.198 163.582C342.503 164.04 343.09 163.969 343.763 163.723C343.802 163.709 343.841 163.694 343.881 163.679C343.665 164.296 343.606 164.963 343.598 165.479C343.596 165.585 343.653 165.695 343.749 165.758C343.805 165.796 343.86 165.806 343.902 165.791C343.927 165.782 343.948 165.764 343.962 165.739C344.351 165.034 344.819 164.529 345.349 164.213C345.631 164.045 345.9 163.919 346.158 163.824C346.803 163.59 347.377 163.564 347.883 163.642C348.426 177.666 349.081 191.683 352.863 205.213C356.185 217.459 361.206 229.078 367.811 239.828C363.277 239.633 357.661 241.89 351.086 242.725C349.346 242.943 347.788 243.329 346.412 243.83C338.926 246.554 336.823 252.688 340.138 253.914C344.068 255.364 357.664 252.08 364.785 253.348C370.126 254.3 372.748 257.694 373.732 259.343C373.8 259.466 373.935 259.523 374.073 259.498C374.09 259.494 374.108 259.489 374.124 259.483C374.235 259.443 374.311 259.344 374.325 259.226C374.675 256.781 375.348 253.942 375.625 251.189C376.867 252.825 378.112 254.453 379.369 256.093C378.383 257.373 378.053 258.709 378.056 258.717C381.432 265.883 382.655 264.94 389.306 270.101C395.066 274.57 393.226 292.047 398.49 290.131C399.067 289.921 399.73 289.478 400.496 288.76C400.959 288.33 401.391 287.903 401.809 287.458C407.027 296.37 411.148 305.853 413.116 316.372C416.047 332.448 413.848 348.849 409.565 364.475C408.191 369.912 407.318 375.386 406.953 380.863C404.122 376.697 399.373 374.892 395.909 376.153C395.506 376.299 395.12 376.488 394.756 376.718C392.871 374.566 390.991 372.426 389.182 370.278C384.532 364.791 377.831 362.007 372.223 357.716C369.711 355.791 366.434 353.917 363.31 353.291C365.795 355.324 368.902 356.999 371.763 358.447C376.405 360.821 379.92 364.697 383.664 368.28C383.172 368.027 382.161 367.759 381.129 366.919C380.699 366.568 380.396 366.116 380.258 365.579C380.244 365.518 380.171 365.497 380.089 365.518C380.074 365.52 380.06 365.524 380.046 365.53C379.98 365.554 379.926 365.603 379.917 365.653C379.799 366.155 379.775 366.562 379.826 366.903C379.271 366.746 378.72 366.644 378.159 366.628C377.069 366.592 375.875 366.816 374.794 367.21C374.368 367.365 373.96 367.545 373.581 367.748C371.722 368.735 371.964 371.755 372.829 372.967C373.278 373.594 374.367 374.144 375.395 374.456C375.597 376.774 377.101 377.781 378.54 377.257C378.951 377.107 379.358 376.832 379.728 376.429C380.958 375.08 381.349 374.838 381.736 374.697C381.794 374.676 381.853 374.657 381.914 374.636C381.966 374.621 382.02 374.604 382.078 374.583C382.16 374.553 382.249 374.517 382.351 374.469C382.745 374.294 382.744 373.821 382.624 373.268C383.043 373.499 383.52 373.62 383.897 373.696L384.106 373.619L384.121 373.459C383.665 373.102 383.356 372.701 383.194 372.277C382.364 370.132 384.075 369.248 383.969 368.578L383.966 368.571C385.164 369.709 386.396 370.81 387.696 371.823C389.033 372.854 390.303 373.967 391.521 375.138C392.306 375.905 393.058 376.692 393.788 377.487C393.674 377.601 393.568 377.714 393.461 377.843C388.667 383.415 385.455 386.738 392.667 393.912C398.013 399.229 400.148 405.004 400.898 407.627C400.977 407.909 401.188 408.109 401.478 408.167C401.622 408.196 401.763 408.187 401.891 408.139C402.016 408.094 402.13 408.014 402.223 407.904C404.627 404.981 406.296 402.439 407.446 399.345L407.713 399.941C407.952 401.518 408.223 403.092 408.547 404.656C406.75 407.047 405.867 409.507 405.521 410.644C405.413 411.018 405.596 411.408 405.946 411.567C407.474 412.242 409.182 413.147 410.989 414.03C411.78 416.517 412.684 418.979 413.693 421.418C414.038 422.231 414.396 423.031 414.764 423.819C411.344 420.209 405.81 417.018 402.838 414.86C402.659 414.729 402.454 414.681 402.242 414.727C402.199 414.734 402.156 414.745 402.117 414.759C401.956 414.818 401.83 414.929 401.734 415.082C399.91 418.095 393.461 429.9 400.309 435.893C403.384 438.585 407.409 438.758 410.822 437.516C414.11 436.318 416.83 433.809 417.589 430.976C417.72 430.487 417.778 429.992 417.754 429.503C422.77 438.105 429.374 445.534 436.479 452.633C431.674 451.853 426.812 451.297 421.896 450.972C407.99 450.315 394.047 448.682 380.499 445.511C381.696 445.323 382.794 445.046 383.808 444.676C387.707 443.257 390.358 440.506 392.67 436.536C395.824 431.145 395.564 424.761 396.093 418.613C396.106 418.379 396.03 418.171 395.872 418.007C395.706 417.84 395.497 417.76 395.26 417.781C393.31 417.948 388.521 418.495 383.955 420.158C380.98 421.24 378.1 422.796 376.16 425.027C371.837 429.987 369.779 439.238 372.76 443.505C369.949 442.709 367.167 441.836 364.408 440.891C363.312 438.842 361.732 436.903 359.668 435.199C347.782 425.344 349.873 425.08 347.319 420.258C346.146 418.056 343.753 418.27 341.024 419.263C339.672 419.756 338.237 420.44 336.827 421.114C335.417 421.786 334.031 422.454 332.779 422.91C332.288 423.087 331.819 423.234 331.377 423.335C330.972 423.433 330.569 423.49 330.174 423.527C326.403 420.854 322.793 417.998 319.33 415.007C320.018 415.238 320.759 415.548 321.556 415.943C324.735 417.512 327.205 417.69 329.351 416.909C333.014 415.575 335.735 411.45 339.43 406.679C345.303 399.117 340.278 400.733 337.371 385.415C334.456 370.1 322.117 375.472 316.349 376.822C316.061 376.888 315.777 376.974 315.498 377.075C310.203 379.002 306.705 386.792 306.913 389.793C307.133 392.953 305.475 400.166 310.582 405.544C311.516 406.518 312.074 407.555 312.351 408.588C308.761 405.09 305.318 401.438 301.994 397.663C302.669 391.47 304.248 385.273 299.697 383.886C297.179 383.112 294.035 383.507 290.856 384.077C287.662 379.918 284.557 375.672 281.503 371.382C284.918 369.331 286.415 365.172 287.814 360.566L288.425 353.858C288.439 353.739 288.382 353.628 288.281 353.575C287.063 352.885 279.344 348.853 271.602 351.671C270.923 351.918 270.243 352.218 269.567 352.578C269.306 352.714 269.059 352.861 268.812 353.015C264.608 346.843 260.413 340.676 256.134 334.637C251.09 327.547 245.67 320.797 239.881 314.393C241.083 314.48 242.133 314.34 243.013 314.02C245.682 313.049 246.789 310.414 245.86 307.371C244.203 301.968 245.401 299.566 244.659 297.257C244.153 295.687 242.29 295.68 240.039 295.593C236.218 295.451 232.7 294.014 229.083 292.866C229.012 292.846 228.937 292.849 228.869 292.874C228.852 292.88 228.834 292.888 228.817 292.897C228.732 292.952 228.686 293.027 228.664 293.124C228.459 294.333 227.873 298.397 228.379 302.587C227.042 301.311 225.685 300.05 224.309 298.805C224.428 296.641 224.469 294.602 224.636 293C224.646 292.914 224.622 292.825 224.564 292.756C224.507 292.687 224.428 292.651 224.336 292.644C223.466 292.585 220.959 292.494 217.514 292.891C216.869 292.35 216.224 291.81 215.566 291.283C218.802 290.105 221.886 289.211 222.998 288.904C223.007 288.901 223.016 288.898 223.024 288.895C223.115 288.862 223.186 288.795 223.219 288.701C223.248 288.601 223.243 288.497 223.177 288.406L218.938 282.231C214.442 275.683 210.1 276.309 203.294 277.023C202.462 277.11 201.653 277.305 200.881 277.586C200.084 277.877 199.325 278.257 198.617 278.701C197.947 278.251 197.271 277.804 196.594 277.356C186.532 270.738 187.825 270.815 176.845 266.006L168.1 256.347C165.909 254.451 163.829 252.573 161.827 250.658C162.617 250.173 163.649 249.537 164.991 249.048C165.315 248.93 165.657 248.821 166.019 248.724C167.076 248.446 168.152 248.487 169.154 248.889C169.191 248.901 169.23 248.9 169.268 248.886C169.339 248.859 169.41 248.791 169.457 248.688C169.521 248.526 169.511 248.343 169.428 248.25C168.777 247.492 168.145 246.987 167.542 246.677C168.43 245.978 169.241 245.202 169.914 244.337C171.735 241.969 173.007 238.715 173.409 235.762C173.972 231.656 168.9 228.55 165.979 228.528C165.438 228.527 164.818 228.666 164.168 228.903C162.995 229.33 161.723 230.076 160.639 230.895C158.5 229.614 156.536 229.4 155.056 229.938C153.049 230.667 151.936 232.785 152.494 235.508C153.302 239.408 153.149 240.109 152.871 240.96C151.92 239.781 150.989 238.57 150.072 237.304C147.422 234.686 145.184 231.608 143.569 228.248C140.503 221.954 133.893 218.208 131.305 211.611C130.222 208.84 128.382 205.332 126.094 203.373C126.188 206.407 128.18 210.023 130.046 212.347C134.459 217.856 135.376 225.534 140.691 230.405C143.471 232.934 145.96 235.757 148.387 238.635C149.732 240.83 150.949 243.03 152.172 245.18L152.044 245.301C151.943 245.402 151.884 245.579 151.915 245.731C151.939 245.885 152.035 245.973 152.144 245.934C152.286 245.898 152.411 245.86 152.549 245.835C155.618 251.197 158.822 256.231 164.316 260.163C139.587 249.386 113.29 241.724 88.9398 230.328C73.0304 222.597 52.4501 211.248 38.8399 200.936C23.1309 189.004 10.4291 174.484 0 157.801Z"
                  fill="white"
                />
                <path
                  d="M482.079 426.126C477.063 416.338 471.37 407.095 462.906 399.806C458.056 395.681 452.796 392.228 447.22 389.479C440.955 383.913 435.261 377.654 431.493 370.096C430.864 368.819 430.297 367.512 429.814 366.173C427.817 360.69 424.144 355.786 423.189 349.944C422.759 347.277 422.219 344.354 421.23 341.835C420.926 344.502 421.584 347.617 422.481 350.127C424.484 355.731 424.989 361.824 428.193 366.966C432.328 373.561 436.156 380.728 441.072 386.783C433.857 383.997 426.203 382.323 418.29 381.828C404.651 381.237 390.924 378.776 378.782 372.284C358.893 361.53 347.745 341.645 335.047 323.885C326.923 312.545 316.822 302.908 305.122 295.312C288.649 284.453 268.864 280.192 251.115 271.967C243.134 268.126 232.803 262.481 225.967 257.344C218.078 251.398 211.691 244.152 206.433 235.817C212.333 252.325 228.359 264.241 244.015 270.875C246.147 271.776 248.286 272.661 250.428 273.539C274.982 283.597 290.376 288.887 310.492 306.696C302.673 310.31 293.279 313.24 284.78 311.297C280.254 310.246 275.643 312.105 269.76 310.119C267.69 309.422 265.535 308.644 263.417 308.122C264.425 309.924 267.738 310.581 269.594 310.831C271.103 311.032 272.599 311.323 274.086 311.649C276.961 312.259 281.213 313.987 284.166 313.111C284.303 313.111 284.479 313.103 284.632 313.094C293.939 312.533 304.194 313.195 312.676 308.664C319.057 314.517 324.994 320.842 330.833 327.277C346.027 344.037 356.945 363.516 377.113 375.253C389.552 382.485 403.665 385.844 417.903 387.085C427.348 388.14 436.252 391.057 444.326 395.607C414.187 385.957 388.529 391.364 359.071 401.211C326.4 412.171 293.81 424.44 258.974 415.916C258.025 415.678 257.078 415.436 256.135 415.182C228.639 408.045 203.758 395.263 177.997 383.68C171.219 380.826 164.13 378.875 156.892 377.605C139.629 374.627 121.959 377.658 104.625 374.864C127.91 383.792 152.618 373.668 177.409 385C198.919 395.205 217.854 408.804 240.103 416.335C233.553 417.966 226.952 420.035 221.289 423.528C217.321 425.986 210.55 429.387 205.806 427.975C203.665 427.336 201.463 426.921 199.255 426.583C192.36 425.564 185.612 427.101 178.789 427.876C178.002 428.017 171.975 429.907 170.828 430.26C168.637 430.931 164.272 432.342 162.035 432.243C165.357 433.965 177.326 428.529 178.859 428.356C184.987 427.91 191.178 428.101 197.325 428.206C192.961 433.975 181.319 445.288 179.442 450.898C178.095 454.815 176.476 458.638 174.015 461.999C172.7 463.799 171.212 466.369 171.243 468.664C172.469 466.664 173.581 464.462 174.591 462.344C176.905 457.498 180.119 456.628 181.543 450.214C183.144 443.058 192.397 437.875 197.748 431.717C202.157 426.643 200.082 428.712 207.135 429.229C211.998 429.584 217.967 426.823 221.981 424.737C229.003 421.115 237.085 419.706 244.739 417.8C248.072 418.776 251.484 419.609 254.996 420.265C289.937 426.856 324.574 415.603 357.673 406.096C348.818 417.644 335.298 433.62 320.563 436.677C311.235 438.647 302.72 441.136 294.388 445.978C293.245 446.636 292.121 447.341 291.085 448.159C290.322 448.752 289.566 449.424 289.063 450.261C288.431 450.913 281.792 454.575 280.724 455.139C277.307 456.941 273.821 458.759 270.136 459.954C273.744 460.224 278.067 457.471 281.105 455.861C282.57 455.083 288.521 451.74 289.44 450.54C291.85 447.051 300.14 444.595 304.009 443.306L314.942 439.663C316.883 438.969 318.841 438.317 320.816 437.726C329.731 435.466 337.559 429.871 344.375 423.892C350.79 418.239 356.643 411.863 361.696 404.949C377.302 400.562 393.259 397.063 409.552 397.196C415.451 397.287 421.269 397.881 426.985 398.926C420.896 399.876 403.021 403.05 398.686 407.803C396.638 410.059 394.411 412.153 392.053 414.082C385.435 419.504 379.73 426.154 372.18 430.359C368.724 432.276 365.164 434.142 361.813 436.235C365.612 435.373 369.393 433.17 372.539 430.927C379.544 425.918 387.318 421.696 393.192 415.285C395.266 413.006 397.351 410.738 399.39 408.431C402.478 404.947 412.598 403.35 417.019 402.66C422.83 401.743 428.685 401.272 434.521 400.575C440.263 402.04 445.891 403.95 451.385 406.251C466.321 412.504 479.925 437.665 480.875 453.059C456.841 406.702 443.566 437.393 423.502 422.137C419.931 419.422 415.27 416.786 410.836 415.918C414.375 418.782 418.788 421.135 422.849 423.182C458.626 441.304 456.757 407.525 482.076 464.29C483.651 474.631 486.515 484.823 490.669 494.698C500.179 516.939 514.979 536.364 531.948 553.456L545.989 548.346C528.805 530.899 512.864 511.757 502.328 489.5C491.528 466.393 488.164 441.123 493.133 416.051C498.375 392.584 500.16 368.241 494.884 344.615C486.305 306.304 460.611 278.893 441.45 246.004C434.098 233.37 426.969 220.634 420.823 207.425C432.403 196.123 436.551 179.338 442.181 164.695C442.273 164.453 442.373 164.176 442.444 163.956C445.35 159.666 444.741 151.968 445.222 147.046C445.455 144.495 445.748 141.948 446.194 139.426C446.735 136.322 447.364 130.674 444.985 128.141C444.747 131.804 444.9 135.656 444.967 139.33C445.161 149.777 439.836 156.225 439.222 164.019C438.021 178.64 428.547 192.217 418.777 202.921C416.277 197.291 413.968 191.568 411.908 185.725C400.193 155.259 398.755 121.911 396.119 89.7335C395.8 85.8521 395.467 81.9728 395.104 78.0963C392.42 49.6139 381.452 17.8531 357.972 0.000137573C368.668 12.6695 377.046 26.5969 382.574 42.2716C387.339 55.8474 391.143 75.2845 393.247 90.0369C396.12 112.513 395.491 135.582 397.77 158.195C395.264 150.389 389.714 145.821 384.601 139.867C382.917 137.187 381.293 134.462 379.984 131.576C377.439 126.059 371.517 123.346 368.235 118.383C366.852 116.293 364.461 113.759 362.056 112.906C363.033 115.246 365.373 117.624 367.321 119.209C371.945 122.98 373.249 129.25 377.509 133.331C379.785 135.492 381.68 138.078 383.096 140.879C387.636 147.079 390.725 153.2 393.733 160.254L399.229 169.758C400.263 179.799 400.529 178.742 403.247 188.523C409.533 211.136 419.809 232.248 433.869 251.04C455.904 280.433 482.131 308.417 489.272 345.782C493.517 368.556 490.489 391.824 484.503 414.001C483.5 418.028 482.693 422.074 482.079 426.126Z"
                  fill="#765E44"
                />
                <path
                  d="M484.161 318.101C481.785 318.463 478.508 318.243 476.731 314.994C473.733 309.51 467.522 308.983 465.042 307.991C462.563 306.998 454.769 307.94 452.203 312.218C449.635 316.496 442.149 325.018 453.685 331.296C465.221 337.575 462.637 341.191 470.215 338.433C477.794 335.674 483.437 334.467 482.248 326.474C481.565 321.891 482.94 319.775 484.402 318.679C484.523 318.588 484.564 318.433 484.507 318.295C484.449 318.157 484.308 318.079 484.161 318.101ZM488.826 302.902L484.051 311.972C483.999 312.071 483.908 312.132 483.798 312.143C483.687 312.155 483.587 312.112 483.517 312.027C482.653 310.983 479.937 308.093 475.279 306.718C469.534 305.018 462.089 305.388 462.159 300.68C462.229 295.974 467.211 290.371 468.052 285.941C468.892 281.51 475.941 278.833 480.211 277.39C484.478 275.949 495.834 276.832 494.853 289.45C493.873 302.068 491.196 297.468 488.826 302.902ZM502.906 304.964C506.031 302.106 510.526 298.588 514.749 297.427C522.257 295.363 530.501 293.48 531.519 279.715C532.536 265.95 527.666 252.215 514.366 261.237C501.065 270.26 499.704 268.971 499.85 279.187C499.967 287.32 498.261 295.128 497.59 303.18C497.165 308.291 497.13 310.246 502.906 304.964ZM501.329 319.04C503.453 320.774 507.333 324.89 508.911 332.704C511.137 343.726 526.496 344.833 529.544 347.072C532.591 349.311 548.092 343.447 551.836 337.173C555.58 330.899 555.503 315.969 545.968 311.85C539.115 308.89 530.482 307.383 523.057 308.235C515.415 309.112 508.076 313.218 501.482 317.083C501.133 317.286 500.926 317.619 500.894 318.022C500.863 318.424 501.017 318.785 501.329 319.04ZM488.755 325.132C490.218 327.9 493.387 333.043 498.267 336.579C505.239 341.631 520.317 344.236 514.101 359.753C507.885 375.269 492.722 374.092 487.879 362.014C483.037 349.935 482.285 351.548 479.076 348.251C475.867 344.954 483.428 339.97 485.649 336.26C487.871 332.549 485.993 328.426 486.521 325.48C486.612 324.969 487 324.59 487.513 324.51C488.026 324.429 488.512 324.673 488.755 325.132Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M493.764 313.253C495.096 312.769 496.568 313.456 497.053 314.787C497.537 316.119 496.851 317.591 495.519 318.076C494.188 318.561 492.715 317.874 492.231 316.542C491.746 315.211 492.432 313.737 493.764 313.253ZM492.362 307.41C493.395 307.034 494.537 307.567 494.913 308.599C495.289 309.632 494.756 310.774 493.724 311.15C492.69 311.526 491.549 310.993 491.173 309.96C490.797 308.928 491.329 307.786 492.362 307.41ZM499.979 310.879C501.011 310.504 502.153 311.037 502.529 312.069C502.905 313.102 502.372 314.244 501.34 314.619C500.307 314.995 499.164 314.463 498.788 313.431C498.412 312.398 498.945 311.256 499.979 310.879ZM500.609 325.475C501.641 325.099 502.784 325.631 503.16 326.665C503.535 327.697 503.003 328.839 501.97 329.216C500.937 329.592 499.795 329.058 499.42 328.026C499.044 326.993 499.576 325.851 500.609 325.475ZM494.675 321.115C496.006 320.63 497.479 321.316 497.963 322.648C498.448 323.98 497.761 325.452 496.43 325.937C495.099 326.421 493.626 325.735 493.141 324.403C492.657 323.071 493.343 321.599 494.675 321.115ZM485.983 312.24C487.314 311.755 488.787 312.442 489.273 313.774C489.757 315.104 489.069 316.578 487.739 317.062C486.407 317.547 484.934 316.861 484.449 315.529C483.965 314.197 484.652 312.725 485.983 312.24Z"
                  fill="#A39885"
                />
                <path
                  d="M341.554 331.302C341.552 331.302 331.309 330.602 338.101 345.376C344.891 360.151 352.042 361.413 359.879 357.052C367.717 352.691 350.124 349.67 347.791 343.263C345.366 336.598 346.435 335.857 341.554 331.302ZM353.248 339.761C353.209 339.683 353.209 339.6 353.246 339.522C353.283 339.444 353.348 339.392 353.434 339.373C367.888 336.171 374.196 331.869 382.416 347.247C389.651 360.78 380.77 361.189 371.278 357.113C359.935 352.242 354.227 341.711 353.248 339.761ZM353.043 327.031C354.261 325.577 361.059 317.436 365.334 311.767C370.045 305.523 382.834 305.397 391.445 314.533C400.054 323.668 393.503 338.34 379.904 335.72C370.86 333.98 360.747 332.804 353.095 327.43L352.982 327.243C352.971 327.163 352.992 327.091 353.043 327.031ZM346.868 324.786C346.751 322.498 346.636 314.638 349.74 305.741C353.434 295.148 355.329 296.723 362.102 296.146C368.875 295.567 377.149 296.52 368.104 302.265C359.06 308.012 360.36 306.216 359.348 311.304C358.362 316.258 351.07 320.778 347.343 324.953C347.269 325.038 347.156 325.067 347.05 325.03C346.943 324.993 346.873 324.899 346.868 324.786ZM343.172 327.995C343.251 328.083 343.264 328.206 343.206 328.309C343.149 328.412 343.038 328.465 342.922 328.446C337.979 327.597 330.73 327.671 329.036 322.43C327.406 317.394 332.4 312.557 335.667 305.548C339.69 296.922 347.316 296.125 347.469 299.651C347.621 303.177 341.48 313.234 340.665 319.279C340.054 323.807 342.105 326.785 343.172 327.995Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M349.828 326.62C348.909 326.955 348.434 327.97 348.769 328.889C349.104 329.809 350.12 330.283 351.04 329.948C351.958 329.614 352.433 328.597 352.098 327.678C351.763 326.759 350.747 326.285 349.828 326.62ZM348.605 330.997C347.687 331.332 347.213 332.348 347.546 333.268C347.881 334.186 348.898 334.661 349.817 334.326C350.736 333.992 351.21 332.975 350.876 332.056C350.541 331.137 349.524 330.663 348.605 330.997ZM346.047 326.557C345.495 326.757 345.211 327.367 345.412 327.919C345.613 328.47 346.222 328.755 346.774 328.554C347.325 328.353 347.609 327.743 347.409 327.192C347.208 326.64 346.598 326.356 346.047 326.557ZM353.781 331.753C353.23 331.954 352.945 332.563 353.146 333.115C353.347 333.666 353.957 333.95 354.508 333.75C355.059 333.549 355.344 332.939 355.143 332.388C354.942 331.836 354.332 331.552 353.781 331.753ZM345.178 330.643C344.627 330.843 344.342 331.453 344.543 332.005C344.744 332.557 345.353 332.84 345.904 332.639C346.455 332.439 346.74 331.829 346.54 331.278C346.338 330.726 345.729 330.442 345.178 330.643ZM349.476 335.204C348.925 335.405 348.641 336.015 348.842 336.567C349.042 337.118 349.652 337.401 350.204 337.201C350.755 337.001 351.039 336.391 350.839 335.84C350.637 335.288 350.028 335.003 349.476 335.204Z"
                  fill="#A39885"
                />
                <path
                  d="M275.201 421.302L284.842 411.954C284.913 411.886 284.94 411.796 284.92 411.7C284.899 411.606 284.837 411.534 284.746 411.502C283.382 411.011 278.899 409.223 274.659 405.572C269.581 401.2 259.698 397.352 252.543 407.212C245.388 417.074 262.932 433.684 275.201 421.302ZM286.842 406.784C286.816 406.867 286.758 406.928 286.676 406.959C286.594 406.989 286.511 406.98 286.436 406.934C282.115 404.223 271.663 406.397 270.697 391.078C269.707 375.394 276.753 378.681 283.528 382.255C290.304 385.829 293.684 392.527 291.625 395.163C289.803 397.494 287.379 405.061 286.842 406.784ZM297.994 409.613C305.197 409.724 311.452 409.281 312.708 399.546C313.963 389.811 302.943 384.628 296.12 391.258C289.817 397.383 291.418 406.663 291.699 408.041C291.721 408.149 291.799 408.229 291.908 408.253L297.994 409.613ZM293.045 414.109C294.727 413.111 308.846 405.155 313.385 416.168C318.217 427.887 305.105 430.963 302.23 429.277C295.805 425.509 294.221 421.138 292.916 414.394C292.895 414.28 292.944 414.169 293.045 414.109ZM288.693 415.57C290.894 420.322 297.291 427.856 296.058 432.782C294.941 437.247 289.406 442.143 285.293 443.074C279.808 444.318 272.369 442.783 275.794 432.772C278.678 424.339 282.368 421.042 288.259 415.487C288.324 415.424 288.408 415.4 288.497 415.417C288.586 415.434 288.655 415.488 288.693 415.57Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M289.006 411.677C289.673 411.434 290.413 411.779 290.656 412.446C290.899 413.114 290.554 413.853 289.886 414.096C289.219 414.339 288.479 413.994 288.237 413.327C287.993 412.66 288.338 411.92 289.006 411.677ZM290.271 414.782C290.646 414.645 291.06 414.84 291.197 415.214C291.332 415.588 291.139 416.003 290.765 416.138C290.39 416.275 289.976 416.082 289.839 415.707C289.704 415.333 289.896 414.918 290.271 414.782ZM285.291 414.059C285.665 413.923 286.08 414.116 286.216 414.49C286.353 414.865 286.159 415.279 285.785 415.415C285.41 415.552 284.997 415.359 284.86 414.984C284.724 414.61 284.917 414.196 285.291 414.059ZM284.057 408.074C284.432 407.938 284.846 408.131 284.983 408.506C285.119 408.88 284.926 409.294 284.551 409.43C284.177 409.567 283.762 409.374 283.627 408.999C283.49 408.625 283.684 408.211 284.057 408.074ZM286.3 409.955C286.675 409.818 287.09 410.011 287.226 410.386C287.362 410.76 287.169 411.175 286.794 411.311C286.42 411.448 286.005 411.254 285.869 410.879C285.733 410.505 285.927 410.09 286.3 409.955ZM291.937 410.127C292.311 409.99 292.726 410.184 292.861 410.558C292.998 410.933 292.805 411.346 292.43 411.483C292.056 411.619 291.642 411.426 291.506 411.052C291.37 410.678 291.562 410.262 291.937 410.127ZM288.417 406.687C289.086 406.444 289.825 406.788 290.067 407.456C290.311 408.125 289.966 408.863 289.298 409.106C288.63 409.349 287.892 409.005 287.648 408.337C287.405 407.669 287.749 406.931 288.417 406.687Z"
                  fill="#A39885"
                />
                <path
                  d="M397.907 218.989L402.173 216.432C402.265 216.377 402.315 216.282 402.306 216.176C402.22 215.111 401.554 209.337 397.049 207.049C392.077 204.524 387.493 207.983 387.835 213.325C388.177 218.666 392.476 221.154 397.907 218.989ZM401.407 209.704C397.312 204.409 398.932 201.087 401.252 195.813C403.573 190.538 411.305 188.478 412.025 191.232C412.745 193.986 417.013 201.574 413.489 204.835C410.417 207.678 406.633 213.287 405.712 214.679C405.662 214.756 405.584 214.799 405.494 214.802C405.404 214.805 405.324 214.768 405.268 214.696L401.407 209.704ZM408.369 216.717L408.402 216.928L408.578 217.051C412.955 217.969 420.894 221.164 424.709 218.444C428.114 216.015 430.644 210.106 427.163 205.89C422.613 200.383 414.034 204.26 411.554 208.839C409.48 212.664 408.601 215.793 408.369 216.717ZM407.637 220.314C409.649 220.603 420.813 222.532 421.902 229.764C423.101 237.715 418.554 240.501 414.641 237.779C410.729 235.055 408.497 235.397 406.84 234.21C405.704 233.395 406.182 231.908 406.693 230.074C407.56 226.973 407.318 223.78 407.326 220.583C407.327 220.501 407.358 220.431 407.42 220.377L407.637 220.314ZM404.772 220.454C404.845 220.5 404.888 220.572 404.896 220.659C404.905 220.746 404.874 220.823 404.81 220.883C402.798 222.772 404.432 225.371 399.524 234.045C394.419 243.065 389.259 242.87 387.562 238.21C385.866 233.55 387.673 231.007 392.347 224.688C394.96 221.156 400.838 217.926 404.772 220.454Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M405.514 215.857C405.836 215.74 406.193 215.906 406.309 216.23C406.427 216.552 406.261 216.907 405.939 217.025C405.616 217.143 405.26 216.976 405.143 216.654C405.025 216.332 405.191 215.975 405.514 215.857ZM407.851 217.823C408.093 217.734 408.361 217.858 408.449 218.101C408.537 218.343 408.412 218.61 408.17 218.699C407.928 218.786 407.661 218.661 407.572 218.42C407.484 218.177 407.61 217.91 407.851 217.823ZM402.805 217.388C403.047 217.3 403.314 217.425 403.402 217.666C403.491 217.909 403.365 218.176 403.123 218.265C402.882 218.352 402.614 218.227 402.526 217.986C402.438 217.744 402.563 217.477 402.805 217.388ZM405.252 219.052C405.494 218.964 405.761 219.089 405.85 219.331C405.937 219.573 405.813 219.84 405.571 219.928C405.328 220.017 405.062 219.891 404.974 219.649C404.885 219.408 405.01 219.14 405.252 219.052ZM407.211 215.997C407.453 215.909 407.72 216.034 407.808 216.276C407.896 216.518 407.772 216.785 407.529 216.874C407.288 216.962 407.021 216.837 406.932 216.595C406.845 216.352 406.968 216.085 407.211 215.997ZM404.056 215.702C404.298 215.615 404.566 215.739 404.654 215.981C404.742 216.224 404.617 216.491 404.376 216.578C404.133 216.667 403.866 216.542 403.778 216.3C403.689 216.058 403.815 215.791 404.056 215.702ZM404.21 217.468C404.533 217.351 404.889 217.517 405.006 217.839C405.124 218.162 404.958 218.518 404.635 218.636C404.313 218.754 403.956 218.588 403.838 218.265C403.722 217.942 403.888 217.586 404.21 217.468ZM406.281 217.708C406.603 217.591 406.961 217.757 407.077 218.079C407.195 218.402 407.028 218.759 406.706 218.875C406.383 218.993 406.028 218.827 405.91 218.504C405.793 218.182 405.959 217.826 406.281 217.708Z"
                  fill="#A39885"
                />
                <path
                  d="M464.74 386.083C465.786 383.567 469.664 375.11 475.47 372.619C482.321 369.679 494.325 372.014 491.707 379.222C489.538 385.192 485.929 387.625 480.455 388.835C475.315 389.974 470.259 388.123 465.192 386.959C464.999 386.914 464.853 386.799 464.762 386.625C464.672 386.451 464.665 386.265 464.74 386.083ZM456.591 384.64C456.745 384.776 456.935 384.828 457.137 384.79C457.34 384.752 457.498 384.634 457.592 384.451C462.046 375.767 473.898 362.888 462.187 354.054C455.72 349.174 446.824 357.927 445.284 364.607C443.482 372.436 453.879 382.24 456.591 384.64ZM455.141 387.987C455.346 388.122 455.451 388.345 455.424 388.59C455.399 388.835 455.25 389.031 455.021 389.122C449.825 391.181 446.161 391.739 439.673 390.411C429.067 388.238 427.455 376.759 433.159 374.348C438.863 371.936 442.363 370.216 446.256 377.847C449.146 383.513 453.227 386.714 455.141 387.987ZM456.369 392.477C454.127 392.435 445.951 392.865 442.988 401.047C439.888 409.601 451.847 415.467 456.725 408.566C459.449 404.709 457.505 397.711 456.998 393.052C456.963 392.727 456.696 392.483 456.369 392.477ZM460.904 390.579C460.721 390.622 460.582 390.729 460.489 390.891C460.399 391.055 460.382 391.231 460.44 391.409C462.017 396.194 464.034 407.123 469.573 407.393C474.605 407.638 480.655 401.002 477.969 394.794C474.924 387.759 463.796 389.891 460.904 390.579Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M459.958 386.212C460.488 386.019 461.074 386.292 461.267 386.823C461.46 387.352 461.187 387.939 460.657 388.133C460.126 388.325 459.54 388.051 459.347 387.521C459.154 386.992 459.427 386.404 459.958 386.212ZM456.98 386.469C457.247 386.373 457.541 386.509 457.638 386.777C457.735 387.043 457.598 387.338 457.331 387.436C457.065 387.532 456.771 387.394 456.673 387.127C456.576 386.861 456.714 386.566 456.98 386.469ZM461.849 384.251C462.116 384.153 462.411 384.291 462.507 384.557C462.604 384.823 462.467 385.119 462.201 385.216C461.935 385.313 461.64 385.175 461.543 384.909C461.445 384.642 461.583 384.348 461.849 384.251ZM462.941 387.25C463.403 387.082 463.914 387.32 464.083 387.782C464.251 388.245 464.013 388.757 463.551 388.924C463.089 389.092 462.577 388.854 462.409 388.392C462.24 387.93 462.479 387.418 462.941 387.25ZM457.567 388.423C458.22 388.185 458.944 388.522 459.183 389.176C459.42 389.829 459.082 390.553 458.428 390.79C457.775 391.028 457.052 390.691 456.815 390.038C456.576 389.383 456.913 388.66 457.567 388.423Z"
                  fill="#A39885"
                />
                <path
                  d="M309.196 319.968C307.459 319.76 301.552 318.839 298.997 315.683C295.984 311.96 295.333 304.129 300.246 304.491C304.317 304.789 306.451 306.596 308.154 309.77C309.755 312.748 309.494 316.199 309.659 319.536C309.664 319.662 309.62 319.774 309.527 319.86C309.435 319.944 309.321 319.983 309.196 319.968ZM309.726 325.259C309.785 325.14 309.783 325.013 309.724 324.894C309.665 324.777 309.565 324.7 309.434 324.673C303.287 323.435 293.254 318.353 289.836 327.138C287.947 331.988 294.912 335.963 299.312 335.747C304.467 335.495 308.716 327.356 309.726 325.259ZM312.048 325.571C312.097 325.421 312.217 325.318 312.373 325.291C312.529 325.265 312.676 325.323 312.773 325.448C314.952 328.3 315.937 330.47 316.247 334.713C316.757 341.651 309.939 344.653 307.452 341.546C304.965 338.438 303.291 336.575 307.33 332.836C310.329 330.059 311.596 326.977 312.048 325.571ZM314.612 324.028C314.977 325.422 316.67 330.403 322.246 330.808C328.078 331.23 329.617 322.811 324.498 321C321.638 319.989 317.649 322.413 314.856 323.539C314.663 323.617 314.558 323.825 314.612 324.028ZM312.647 321.556C312.705 321.661 312.795 321.729 312.912 321.757C313.028 321.785 313.14 321.764 313.239 321.697C315.924 319.887 322.329 316.733 321.53 313.26C320.802 310.106 315.643 307.523 312.273 310.268C308.454 313.377 311.716 319.888 312.647 321.556Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M310.11 322.902C309.898 322.608 309.965 322.197 310.26 321.986C310.553 321.774 310.963 321.841 311.175 322.135C311.387 322.429 311.32 322.839 311.027 323.051C310.733 323.263 310.321 323.197 310.11 322.902ZM310.789 324.698C310.683 324.551 310.717 324.345 310.865 324.239C311.012 324.132 311.219 324.164 311.325 324.312C311.431 324.461 311.398 324.668 311.25 324.774C311.103 324.881 310.896 324.847 310.789 324.698ZM308.566 322.076C308.46 321.928 308.495 321.722 308.643 321.616C308.79 321.509 308.997 321.541 309.104 321.689C309.211 321.837 309.176 322.044 309.028 322.151C308.88 322.257 308.673 322.224 308.566 322.076ZM310.231 320.878C310.046 320.621 310.104 320.262 310.361 320.078C310.618 319.892 310.976 319.951 311.161 320.207C311.345 320.464 311.287 320.821 311.03 321.007C310.774 321.191 310.416 321.133 310.231 320.878ZM311.895 323.994C312.156 324.358 312.662 324.44 313.025 324.179C313.388 323.918 313.47 323.411 313.208 323.048C312.948 322.686 312.442 322.603 312.077 322.864C311.715 323.126 311.634 323.632 311.895 323.994Z"
                  fill="#A39885"
                />
                <path
                  d="M390.281 416.65C389.848 416.47 389.011 415.987 388.37 414.784C387.463 413.089 384.894 413.662 384.285 413.445C383.675 413.227 381.425 414.947 381.119 416.158C380.815 417.37 381.559 419.811 383.323 420.018C384.591 420.166 386.079 419.989 387.252 419.487C388.461 418.967 389.462 417.936 390.353 416.978L390.402 416.795L390.281 416.65Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M389.983 416.32C389.479 416.135 388.496 415.848 387.532 415.989C386.152 416.189 384.209 417.726 382.934 414.891C381.659 412.054 383.431 410.316 385.461 411.314C387.493 412.313 387.372 412.004 388.127 412.041C388.884 412.077 388.696 413.685 388.923 414.454C389.15 415.225 389.867 415.538 390.179 415.995C390.233 416.074 390.238 416.172 390.194 416.247L389.983 416.32Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M389.575 412.177C388.883 412.605 387.813 413.512 388.537 414.711C388.931 415.365 389.338 416.275 388.606 417.683C388.368 418.141 388.304 418.813 388.933 419.705L389.11 419.764L389.225 419.661C389.167 419.198 389.266 418.75 389.494 418.342C390.243 417.011 391.292 416.523 391.211 416.165C391.083 415.606 389.473 415.442 389.462 413.501C389.46 413.121 389.576 412.713 389.825 412.287L389.766 412.168L389.575 412.177Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M454.799 431.103C454.121 431.67 452.577 432.649 450.002 432.673C446.37 432.706 445.081 437.51 444.184 438.34C443.287 439.171 444.201 444.445 445.962 446.015C447.724 447.586 452.464 448.475 454.352 445.701C455.712 443.708 456.716 441.062 456.9 438.654C457.088 436.176 456.234 433.598 455.411 431.27C455.367 431.148 455.275 431.06 455.149 431.027C455.023 430.992 454.899 431.019 454.799 431.103Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M455.141 430.705C454.08 431.335 451.974 432.43 449.728 432.729C446.515 433.156 441.458 431.443 439.778 437.405C438.1 443.365 442.859 445.543 447.033 442.534C451.208 439.522 451.065 440.159 452.764 439.655C454.462 439.152 453.354 436.301 453.537 434.751C453.72 433.202 455.213 432.213 455.725 431.191C455.813 431.013 455.783 430.828 455.652 430.717C455.517 430.604 455.318 430.599 455.141 430.705Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M447.42 428.589C447.533 430.121 448.116 432.707 450.757 432.544C452.198 432.455 454.079 432.569 455.796 435.027C456.355 435.827 457.424 436.519 459.468 436.248C459.57 436.236 459.675 436.132 459.721 436.002C459.766 435.872 459.736 435.754 459.65 435.721C458.826 435.414 458.16 434.856 457.677 434.115C456.102 431.697 456.204 429.512 455.533 429.336C454.484 429.062 452.803 431.615 449.542 429.936C448.902 429.606 448.321 429.054 447.824 428.265C447.774 428.183 447.671 428.181 447.572 428.261C447.473 428.339 447.412 428.473 447.42 428.589Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M428.384 363.32C428.798 363.098 429.701 362.756 431.037 363.019C432.924 363.392 434.107 361.039 434.66 360.704C435.214 360.371 435.306 357.539 434.561 356.536C433.817 355.534 431.455 354.566 430.179 355.801C429.262 356.688 428.457 357.953 428.103 359.18C427.741 360.444 427.907 361.872 428.085 363.168L428.195 363.321L428.384 363.32Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M428.829 363.299C429.29 363.026 430.133 362.446 430.636 361.609C431.353 360.413 431.391 357.936 434.396 358.744C437.399 359.551 437.623 362.024 435.565 362.965C433.508 363.905 433.822 364.006 433.315 364.568C432.809 365.132 431.683 363.97 430.943 363.658C430.203 363.346 429.508 363.703 428.957 363.656C428.86 363.647 428.781 363.59 428.751 363.508C428.721 363.426 428.752 363.343 428.829 363.299Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M432.295 365.604C432.401 364.797 432.376 363.394 430.989 363.196C430.232 363.088 429.27 362.827 428.644 361.37C428.439 360.895 427.96 360.422 426.871 360.343L426.714 360.444L426.721 360.597C427.115 360.844 427.4 361.205 427.571 361.64C428.128 363.064 427.842 364.184 428.171 364.347C428.684 364.603 429.83 363.459 431.341 364.677C431.637 364.916 431.878 365.266 432.051 365.728L432.182 365.757L432.295 365.604Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M327.533 437.54C326.942 438.199 325.555 439.389 323.01 439.783C319.42 440.338 318.835 445.277 318.067 446.228C317.299 447.179 318.962 452.267 320.929 453.568C322.899 454.871 327.718 455.068 329.188 452.052C330.246 449.884 330.86 447.121 330.696 444.712C330.526 442.233 329.311 439.804 328.162 437.619C328.101 437.503 327.996 437.43 327.868 437.415C327.738 437.398 327.62 437.443 327.533 437.54Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M327.814 437.097C326.854 437.874 324.927 439.26 322.747 439.878C319.63 440.762 314.378 439.795 313.573 445.935C312.768 452.074 317.791 453.548 321.49 449.968C325.188 446.389 325.138 447.039 326.747 446.298C328.356 445.554 326.848 442.893 326.807 441.333C326.767 439.773 328.101 438.579 328.461 437.495C328.524 437.306 328.467 437.127 328.32 437.036C328.171 436.943 327.974 436.968 327.814 437.097Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M319.869 436.113C320.201 437.613 321.15 440.088 323.739 439.547C325.152 439.253 327.031 439.095 329.084 441.28C329.752 441.993 330.91 442.524 332.892 441.962C332.992 441.935 333.081 441.817 333.107 441.681C333.133 441.546 333.087 441.434 332.997 441.414C332.136 441.229 331.398 440.772 330.814 440.109C328.907 437.942 328.695 435.764 328.005 435.688C326.928 435.568 325.63 438.333 322.163 437.142C321.482 436.907 320.827 436.445 320.223 435.734C320.161 435.661 320.059 435.674 319.972 435.766C319.885 435.857 319.844 436 319.869 436.113Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M212.87 428.791C212.664 428.181 212.409 426.881 213.07 425.135C214.003 422.669 211.092 420.533 210.767 419.709C210.44 418.884 206.634 418.114 205.108 418.891C203.583 419.67 201.735 422.642 203.113 424.65C204.104 426.092 205.629 427.468 207.209 428.225C208.837 429.003 210.804 429.105 212.597 429.16C212.692 429.164 212.772 429.123 212.829 429.046C212.885 428.971 212.9 428.88 212.87 428.791Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M212.942 428.184C212.678 427.498 212.087 426.226 211.071 425.354C209.619 424.112 206.279 423.495 208.053 419.62C209.83 415.743 213.225 416.003 214.027 418.999C214.831 421.998 215.038 421.594 215.683 422.407C216.33 423.221 214.501 424.478 213.911 425.407C213.32 426.337 213.644 427.359 213.455 428.094C213.422 428.221 213.325 428.317 213.207 428.336C213.09 428.358 212.985 428.298 212.942 428.184Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M216.85 424.023C215.783 423.697 213.88 423.411 213.297 425.239C212.978 426.237 212.406 427.48 210.293 427.994C209.605 428.162 208.854 428.703 208.5 430.157C208.482 430.228 208.524 430.328 208.6 430.392C208.677 430.458 208.764 430.468 208.809 430.418C209.233 429.942 209.787 429.638 210.414 429.507C212.464 429.078 213.915 429.72 214.209 429.313C214.671 428.678 213.388 426.868 215.379 425.103C215.77 424.757 216.297 424.51 216.963 424.382C217.029 424.369 217.059 424.298 217.031 424.212C217.004 424.125 216.93 424.048 216.85 424.023Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M185.126 445.333C185.108 445.776 184.948 446.68 184.086 447.644C182.87 449.006 184.219 451.108 184.224 451.723C184.229 452.337 186.497 453.782 187.678 453.658C188.856 453.537 190.791 452.074 190.398 450.437C190.117 449.257 189.474 447.989 188.642 447.105C187.786 446.198 186.539 445.643 185.395 445.162L185.217 445.175L185.126 445.333Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M185.094 445.069C184.97 445.678 184.664 446.831 184.015 447.766C183.086 449.103 180.739 450.403 182.387 453.042C184.033 455.683 186.45 454.651 186.746 452.083C187.039 449.514 187.226 449.781 187.615 448.981C188.003 448.18 186.569 447.627 186.055 447.035C185.54 446.443 185.678 445.552 185.471 445.017C185.436 444.925 185.358 444.873 185.272 444.885C185.184 444.896 185.115 444.97 185.094 445.069Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M181.696 447.222C182.303 447.698 183.462 448.357 184.295 447.32C184.749 446.754 185.427 446.095 186.922 446.289C187.407 446.352 188.027 446.188 188.617 445.338L188.611 445.16L188.483 445.093C188.09 445.294 187.658 445.352 187.219 445.281C185.787 445.049 185.011 444.273 184.718 444.461C184.261 444.758 184.641 446.247 182.914 446.89C182.575 447.016 182.175 447.046 181.712 446.962L181.627 447.055L181.696 447.222Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M193.087 393.076C192.874 392.379 192.624 390.888 193.435 388.923C194.577 386.146 191.335 383.621 190.991 382.671C190.647 381.722 186.339 380.723 184.576 381.56C182.814 382.393 180.613 385.719 182.119 388.044C183.199 389.72 184.89 391.334 186.665 392.249C188.489 393.189 190.726 393.368 192.762 393.487C192.872 393.494 192.967 393.453 193.032 393.368C193.1 393.284 193.118 393.181 193.087 393.076Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M193.28 393.466C193.139 392.454 192.984 390.5 193.48 388.695C194.186 386.112 197.117 382.814 193.117 379.623C189.119 376.427 185.935 379.349 186.882 383.493C187.832 387.639 187.397 387.324 187.232 388.779C187.068 390.233 189.595 390.307 190.715 390.944C191.838 391.58 192.111 393.038 192.724 393.754C192.829 393.876 192.979 393.915 193.107 393.849C193.235 393.784 193.304 393.633 193.28 393.466Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M197.373 388.269C196.17 387.862 194.013 387.475 193.288 389.539C192.895 390.664 192.203 392.057 189.779 392.576C188.99 392.743 188.12 393.337 187.67 394.976C187.647 395.057 187.69 395.171 187.776 395.248C187.861 395.323 187.961 395.34 188.012 395.284C188.511 394.756 189.149 394.43 189.87 394.299C192.218 393.877 193.845 394.656 194.197 394.203C194.741 393.495 193.338 391.392 195.665 389.45C196.122 389.069 196.726 388.805 197.49 388.681C197.569 388.669 197.601 388.591 197.571 388.49C197.545 388.387 197.463 388.298 197.373 388.269Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M271.65 284.413C271.445 283.804 271.188 282.504 271.849 280.757C272.782 278.291 269.872 276.156 269.547 275.332C269.22 274.508 265.414 273.736 263.887 274.514C262.363 275.292 260.516 278.264 261.893 280.273C262.884 281.714 264.41 283.09 265.989 283.848C267.616 284.625 269.584 284.727 271.376 284.782C271.471 284.786 271.553 284.745 271.61 284.669C271.666 284.594 271.68 284.502 271.65 284.413Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M271.722 283.806C271.458 283.121 270.867 281.847 269.851 280.977C268.399 279.734 265.059 279.118 266.833 275.242C268.61 271.366 272.005 271.625 272.807 274.622C273.611 277.62 273.818 277.216 274.463 278.029C275.109 278.844 273.281 280.101 272.692 281.028C272.1 281.959 272.424 282.981 272.235 283.716C272.202 283.844 272.105 283.939 271.987 283.959C271.87 283.98 271.765 283.92 271.722 283.806Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M275.63 279.645C274.563 279.32 272.66 279.032 272.078 280.862C271.758 281.86 271.185 283.102 269.073 283.617C268.384 283.785 267.635 284.325 267.28 285.779C267.261 285.851 267.304 285.949 267.38 286.014C267.458 286.08 267.544 286.09 267.589 286.04C268.014 285.563 268.567 285.261 269.193 285.128C271.244 284.7 272.695 285.342 272.989 284.935C273.452 284.299 272.167 282.489 274.16 280.724C274.551 280.38 275.077 280.132 275.742 280.003C275.81 279.992 275.839 279.921 275.811 279.835C275.784 279.746 275.71 279.67 275.63 279.645Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M435.656 178.579C435.356 178.25 434.654 177.659 433.373 177.475C431.567 177.215 431.248 174.736 430.857 174.263C430.466 173.789 431.275 171.224 432.257 170.56C433.24 169.896 435.66 169.773 436.415 171.28C436.957 172.363 437.28 173.748 437.209 174.96C437.138 176.205 436.538 177.432 435.972 178.537L435.825 178.64L435.656 178.579Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M435.801 178.8C435.315 178.415 434.339 177.728 433.24 177.429C431.67 177 429.037 177.513 428.601 174.433C428.166 171.352 430.681 170.587 432.558 172.366C434.435 174.145 434.405 173.818 435.217 174.183C436.03 174.548 435.285 175.894 435.273 176.677C435.261 177.461 435.936 178.054 436.123 178.597C436.155 178.692 436.129 178.782 436.054 178.828C435.98 178.874 435.88 178.863 435.801 178.8Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M431.814 179.335C431.974 178.58 432.437 177.331 433.741 177.59C434.452 177.731 435.397 177.8 436.416 176.692C436.749 176.331 437.328 176.059 438.328 176.33L438.436 176.47L438.382 176.605C437.951 176.703 437.582 176.936 437.292 177.271C436.345 178.37 436.249 179.465 435.904 179.508C435.362 179.574 434.697 178.19 432.96 178.806C432.62 178.927 432.293 179.164 431.994 179.523L431.867 179.509L431.814 179.335Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M235.419 269.012C234.99 269.127 234.079 269.243 232.903 268.706C231.241 267.948 229.634 269.861 229.049 270.048C228.465 270.235 227.758 272.832 228.227 273.921C228.692 275.011 230.664 276.423 232.111 275.563C233.153 274.944 234.174 273.953 234.77 272.895C235.383 271.808 235.543 270.454 235.662 269.219L235.595 269.051L235.419 269.012Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M235.661 268.903C235.042 268.965 233.851 269.016 232.765 268.673C231.212 268.184 229.275 266.329 227.244 268.686C225.211 271.042 226.913 273.044 229.453 272.563C231.995 272.08 231.794 272.339 232.673 272.471C233.553 272.605 233.656 271.071 234.068 270.405C234.482 269.737 235.372 269.604 235.823 269.248C235.9 269.187 235.926 269.097 235.889 269.017C235.854 268.938 235.762 268.893 235.661 268.903Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M232.597 266.298C232.322 267.02 232.037 268.321 233.274 268.809C233.948 269.073 234.781 269.525 235.039 271.01C235.124 271.493 235.464 272.035 236.451 272.347L236.619 272.288L236.645 272.146C236.336 271.831 236.152 271.435 236.089 270.995C235.886 269.558 236.397 268.586 236.129 268.364C235.711 268.017 234.402 268.82 233.274 267.362C233.054 267.076 232.906 266.703 232.85 266.236L232.735 266.182L232.597 266.298Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M389.889 155.386C389.06 154.985 387.47 153.936 386.348 151.509C384.763 148.077 379.654 148.91 378.483 148.414C377.311 147.919 372.7 151.041 371.963 153.383C371.225 155.728 372.412 160.603 375.848 161.207C378.323 161.644 381.262 161.463 383.626 160.611C386.053 159.729 388.136 157.814 389.993 156.036C390.091 155.941 390.131 155.822 390.107 155.685C390.089 155.551 390.012 155.442 389.889 155.386Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M389.34 154.701C388.372 154.284 386.476 153.609 384.565 153.776C381.834 154.013 377.847 156.809 375.665 151.101C373.486 145.388 377.161 142.176 381.033 144.364C384.907 146.555 384.702 145.938 386.183 146.094C387.665 146.25 387.114 149.384 387.474 150.921C387.829 152.459 389.202 153.156 389.763 154.085C389.859 154.249 389.86 154.444 389.765 154.584C389.667 154.725 389.501 154.771 389.34 154.701Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M389.007 146.526C387.604 147.288 385.397 148.947 386.685 151.382C387.384 152.71 388.079 154.545 386.483 157.223C385.963 158.094 385.767 159.406 386.898 161.227C386.952 161.32 387.095 161.377 387.238 161.364C387.382 161.349 387.481 161.271 387.476 161.175C387.413 160.263 387.656 159.392 388.152 158.618C389.773 156.092 391.89 155.25 391.768 154.538C391.579 153.428 388.44 152.924 388.635 149.116C388.676 148.367 388.951 147.578 389.487 146.769C389.543 146.689 389.502 146.586 389.386 146.53C389.269 146.467 389.115 146.467 389.007 146.526Z"
                  fill="#B2CEDE"
                />
                <path
                  d="M425.771 295.775L434.543 287.271C434.607 287.21 434.633 287.128 434.613 287.041C434.595 286.955 434.538 286.889 434.456 286.859C433.214 286.414 429.137 284.785 425.279 281.465C420.659 277.487 411.668 273.987 405.158 282.958C398.65 291.928 414.61 307.04 425.771 295.775ZM436.363 282.568C436.339 282.643 436.286 282.699 436.212 282.727C436.136 282.754 436.062 282.747 435.993 282.704C432.061 280.237 422.554 282.216 421.674 268.278C420.773 254.01 427.185 256.999 433.348 260.251C439.511 263.503 442.587 269.596 440.713 271.995C439.057 274.116 436.851 281 436.363 282.568ZM446.508 285.141C453.061 285.243 458.752 284.839 459.894 275.983C461.037 267.126 451.01 262.411 444.802 268.443C439.069 274.014 440.525 282.458 440.781 283.712C440.8 283.81 440.873 283.882 440.97 283.904L446.508 285.141ZM442.006 289.23C443.537 288.324 456.381 281.085 460.511 291.104C464.906 301.766 452.978 304.564 450.361 303.03C444.516 299.602 443.076 295.626 441.889 289.491C441.869 289.386 441.914 289.285 442.006 289.23ZM438.046 290.561C440.049 294.885 445.868 301.739 444.747 306.219C443.73 310.282 438.696 314.736 434.953 315.584C429.962 316.714 423.196 315.319 426.312 306.211C428.935 298.539 432.292 295.54 437.652 290.485L437.869 290.422C437.949 290.437 438.013 290.487 438.046 290.561Z"
                  fill="#D6E2ED"
                />
                <path
                  d="M438.331 287.02C438.938 286.799 439.61 287.112 439.832 287.719C440.053 288.328 439.74 289 439.133 289.221C438.525 289.442 437.852 289.128 437.631 288.52C437.41 287.912 437.723 287.241 438.331 287.02ZM439.482 289.843C439.823 289.72 440.199 289.897 440.323 290.236C440.447 290.578 440.272 290.954 439.931 291.078C439.59 291.203 439.213 291.027 439.089 290.685C438.966 290.346 439.141 289.968 439.482 289.843ZM434.951 289.186C435.293 289.062 435.67 289.237 435.793 289.578C435.917 289.919 435.741 290.296 435.4 290.421C435.061 290.544 434.684 290.369 434.559 290.028C434.435 289.687 434.612 289.31 434.951 289.186ZM433.829 283.742C434.17 283.618 434.546 283.793 434.67 284.134C434.794 284.475 434.62 284.851 434.278 284.976C433.937 285.1 433.56 284.924 433.436 284.583C433.313 284.242 433.487 283.866 433.829 283.742ZM435.87 285.452C436.211 285.328 436.588 285.503 436.712 285.844C436.835 286.186 436.66 286.562 436.319 286.686C435.979 286.81 435.602 286.635 435.477 286.293C435.353 285.953 435.529 285.576 435.87 285.452ZM440.998 285.609C441.338 285.485 441.716 285.66 441.839 286.001C441.963 286.342 441.788 286.718 441.447 286.843C441.106 286.967 440.73 286.791 440.606 286.45C440.481 286.109 440.657 285.733 440.998 285.609ZM437.796 282.48C438.404 282.259 439.076 282.572 439.297 283.18C439.518 283.788 439.204 284.46 438.597 284.681C437.989 284.902 437.318 284.588 437.097 283.981C436.876 283.372 437.189 282.701 437.796 282.48Z"
                  fill="#A39885"
                />
              </svg>
            </div>
                {/* PAGE 2 (Left Column) */}
                <div className="w-1/2 shrink-0 flex flex-col gap-4 h-full justify-between">
                  {/* image9 */}

                  {/* LAYER 1: Outer Slot Container */}
                  <div
                    data-image-slot="true"
                    className="w-full h-[460px] shrink-0 bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                    onMouseEnter={() => setHoveredSlot("image9")}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onClick={(e) => {
                      if (e.altKey) return;
                      e.stopPropagation();
                      setActiveSlot("image9");
                    }}
                  >
                    {/* Canva-Style Box Indicator */}
                    <BoxIndicator isVisible={isSlotActive("image9")} />

                    {/* LAYER 2: Middle Mouse Event Container */}
                    <div
                      className="w-full h-full relative overflow-hidden flex items-center justify-center"
                      onMouseMove={(e) => handleMouseMove("image9", e)}
                      onMouseUp={() => handleMouseUp("image9")}
                      onMouseLeave={() => handleMouseLeave("image9")}
                    >
                      {images.image9 ? (
                        <>
                          {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                          <div
                            className="w-full h-full cursor-grab active:cursor-grabbing"
                            onMouseDown={(e) => handleMouseDown("image9", e)}
                          >
                            <ImageEditor
                              src={images.image9}
                              scale={scale.image9}
                              position={position.image9}
                              rotation={rotation.image9}
                                  isProcessing={processingSlots.image9}
                                objectFit="cover"
                            />
                          </div>

                          {/* Zoom Controls */}
                          <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                            <button
                              type="button"
                              onClick={() => handleZoom("image9", "in")}
                              className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                              title="Zoom In"
                            >
                              <ZoomIn className="w-4 h-4 text-gray-700" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleZoom("image9", "out")}
                              className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                              title="Zoom Out"
                            >
                              <ZoomOut className="w-4 h-4 text-gray-700" />
                            </button>
                          </div>

                          {/* Rotate */}
                          <button
                            type="button"
                            onClick={() => handleRotate("image9")}
                            className="absolute top-24 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                            title="Rotate image"
                          >
                            <RotateCw className="w-4 h-4 text-gray-700" />
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={(e) => openImageSourceModal("image9", e)}
                            className="absolute top-24 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            title="Edit image"
                          >
                            <Pencil className="w-4 h-4 text-gray-700" />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete("image9", fileInputRef9)
                            }
                            className="absolute top-24 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            title="Delete image"
                          >
                            <Trash className="w-4 h-4 text-red-500" />
                          </button>
                        </>
                      ) : (
                        <div
                          data-html2canvas-ignore="true"
                          onClick={(e) => openImageSourceModal("image9", e)}
                          className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                        >
                          Select Image
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        ref={fileInputRef9}
                        onChange={(e) => handleImageChange("image9", e)}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* Description Section with Drag & Lock */}
                  <div
                    data-safezone-container="true"
                    className={`flex flex-col h-[200px] shrink-0 relative z-[19] border-[3.5px] border-solid border-transparent rounded-lg p-2 transition-all duration-150 group/sec ${
                      lockedSections.description
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                    }`}
                  >
                    {/* Lock button */}
                    <button
                      type="button"
                      data-html2canvas-ignore="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSectionLock("description");
                      }}
                      className={`absolute top-1 right-1 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                        lockedSections.description
                          ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                          : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                      }`}
                      title={
                        lockedSections.description
                          ? "Unlock Description Section"
                          : "Lock Description Section"
                      }
                    >
                      {lockedSections.description ? (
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

                    {!isFieldDeleted("propertyDescription") && (
                      <DraggableBox
                        id="propertyDescription"
                        position={fieldPositions.propertyDescription}
                        onPositionChange={updateFieldPosition}
                        label="Description"
                        zoom={0.55}
                        disabled={lockedSections.description}
                        containerClassName="w-full flex flex-col"
                        className="w-full flex flex-col"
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
                          rows={6}
                          onChange={(e) => setDescription(e.target.value)}
                          onChangeStyle={(s) =>
                            updateFieldStyle("description", s)
                          }
                          inputStyle={fieldStyles.description}
                          wrapperClassName="!flex !flex-col w-full"
                          className="font-normal text-[12px] w-full min-h-[120px] h-auto z-20 text-white leading-[1.6] bg-transparent text-left focus:outline-none border-none placeholder-white placeholder:font-normal"
                          style={{ fontFamily: "Arial, sans-serif" }}
                          placeholder="This centrally located 2 bedroom, 2 bathroom home boasts incredible, totally unobstructed VIEWS overlooking Brighouse Park & to the South and South Westproviding unhindered privacy. The perfect floorplan with open concept living and cross unit bedrooms. Dark laminate flooring, S/S appliances, Gas range and a large open ‘den/nook’ area perfect for the home office. Huge private balcony, great building amenities including exercise room, sauna, roof top courtyard and outdoor kids playground. With parking, and storage locker and balance of the the 5-10 warranty, this home provides nothing but exceptional value. Call today to set up your viewing. MLS # V981073 This centrally located 2 bedroom, 2 bathroom home boasts incredible, totally unobstructed VIEWS overlooking Brighouse Park & to the South and South Westproviding unhindered privacy. The perfect floorplan with open concept living and cross unit bedrooms. Dark laminate flooring, S/S appliances, Gas range and a large open ‘den/nook’ area perfect for the home office. Huge private balcony, great building amenities including exercise room, sauna, roof top courtyard and outdoor kids playground. With parking, and storage locker and balance of the the 5-10 warranty, this home provides nothing but exceptional value. Call today to set up your viewing. MLS # 00000"
                        />
                      </DraggableBox>
                    )}
                  </div>

                  {/* image10 & image11 */}
                  <div className="grid grid-cols-2 gap-4 shrink-0">
                    {/* LAYER 1: Outer Slot Container */}
                    <div
                      data-image-slot="true"
                      className="w-full h-[250px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                      onMouseEnter={() => setHoveredSlot("image10")}
                      onMouseLeave={() => setHoveredSlot(null)}
                      onClick={(e) => {
                        if (e.altKey) return;
                        e.stopPropagation();
                        setActiveSlot("image10");
                      }}
                    >
                      {/* Canva-Style Box Indicator */}
                      <BoxIndicator isVisible={isSlotActive("image10")} />

                      {/* LAYER 2: Middle Mouse Event Container */}
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image10", e)}
                        onMouseUp={() => handleMouseUp("image10")}
                        onMouseLeave={() => handleMouseLeave("image10")}
                      >
                        {images.image10 ? (
                          <>
                            {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image10", e)}
                            >
                              <ImageEditor
                                src={images.image10}
                                scale={scale.image10}
                                position={position.image10}
                                rotation={rotation.image10}
                                  isProcessing={processingSlots.image10}
                                objectFit="cover"
                              />
                            </div>

                            {/* Zoom Controls */}
                            <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                              <button
                                type="button"
                                onClick={() => handleZoom("image10", "in")}
                                className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                title="Zoom In"
                              >
                                <ZoomIn className="w-4 h-4 text-gray-700" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleZoom("image10", "out")}
                                className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                title="Zoom Out"
                              >
                                <ZoomOut className="w-4 h-4 text-gray-700" />
                              </button>
                            </div>

                            {/* Rotate */}
                            <button
                              type="button"
                              onClick={() => handleRotate("image10")}
                              className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={(e) =>
                                openImageSourceModal("image10", e)
                              }
                              className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Edit image"
                            >
                              <Pencil className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete("image10", fileInputRef10)
                              }
                              className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-4 h-4 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={(e) => openImageSourceModal("image10", e)}
                            className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                          >
                            Select Image
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          ref={fileInputRef10}
                          onChange={(e) => handleImageChange("image10", e)}
                          className="hidden"
                        />
                      </div>
                    </div>

                    {/* LAYER 1: Outer Slot Container */}
                    <div
                      data-image-slot="true"
                      className="w-full h-[250px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                      onMouseEnter={() => setHoveredSlot("image11")}
                      onMouseLeave={() => setHoveredSlot(null)}
                      onClick={(e) => {
                        if (e.altKey) return;
                        e.stopPropagation();
                        setActiveSlot("image11");
                      }}
                    >
                      {/* Canva-Style Box Indicator */}
                      <BoxIndicator isVisible={isSlotActive("image11")} />

                      {/* LAYER 2: Middle Mouse Event Container */}
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image11", e)}
                        onMouseUp={() => handleMouseUp("image11")}
                        onMouseLeave={() => handleMouseLeave("image11")}
                      >
                        {images.image11 ? (
                          <>
                            {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image11", e)}
                            >
                              <ImageEditor
                                src={images.image11}
                                scale={scale.image11}
                                position={position.image11}
                                rotation={rotation.image11}
                                  isProcessing={processingSlots.image11}
                                objectFit="cover"
                              />
                            </div>

                            {/* Zoom Controls */}
                            <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                              <button
                                type="button"
                                onClick={() => handleZoom("image11", "in")}
                                className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                title="Zoom In"
                              >
                                <ZoomIn className="w-4 h-4 text-gray-700" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleZoom("image11", "out")}
                                className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                title="Zoom Out"
                              >
                                <ZoomOut className="w-4 h-4 text-gray-700" />
                              </button>
                            </div>

                            {/* Rotate */}
                            <button
                              type="button"
                              onClick={() => handleRotate("image11")}
                              className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={(e) =>
                                openImageSourceModal("image11", e)
                              }
                              className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Edit image"
                            >
                              <Pencil className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete("image11", fileInputRef11)
                              }
                              className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-4 h-4 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={(e) => openImageSourceModal("image11", e)}
                            className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                          >
                            Select Image
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          ref={fileInputRef11}
                          onChange={(e) => handleImageChange("image11", e)}
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* PAGE 3 (Right Column) */}
                <div
                  className="flex gap-4"
                  style={{
                    width: showBleed
                      ? "calc(50% + 0.375in)"
                      : "calc(50% + 0.25in)",
                    marginRight: showBleed ? "-0.375in" : "-0.25in",
                  }}
                >
                  {/* Left Sub-column (70%) */}
                  <div className="w-[70%] shrink-0 flex flex-col gap-[55px] relative z-10">
                    <div className="grid grid-cols-2 gap-4">
                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[180px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                        onMouseEnter={() => setHoveredSlot("image12")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image12");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image12")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image12", e)}
                          onMouseUp={() => handleMouseUp("image12")}
                          onMouseLeave={() => handleMouseLeave("image12")}
                        >
                          {images.image12 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image12", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image12}
                                  scale={scale.image12}
                                  position={position.image12}
                                  rotation={rotation.image12}
                                  isProcessing={processingSlots.image12}
                                objectFit="cover"
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image12", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image12", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image12")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image12", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image12", fileInputRef12)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) =>
                                openImageSourceModal("image12", e)
                              }
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                            >
                              Select Image
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef12}
                            onChange={(e) => handleImageChange("image12", e)}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[180px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                        onMouseEnter={() => setHoveredSlot("image13")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image13");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image13")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image13", e)}
                          onMouseUp={() => handleMouseUp("image13")}
                          onMouseLeave={() => handleMouseLeave("image13")}
                        >
                          {images.image13 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image13", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image13}
                                  scale={scale.image13}
                                  position={position.image13}
                                  rotation={rotation.image13}
                                  isProcessing={processingSlots.image13}
                                objectFit="cover"
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image13", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image13", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image13")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image13", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image13", fileInputRef13)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) =>
                                openImageSourceModal("image13", e)
                              }
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                            >
                              Select Image
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef13}
                            onChange={(e) => handleImageChange("image13", e)}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[180px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                        onMouseEnter={() => setHoveredSlot("image14")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image14");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image14")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image14", e)}
                          onMouseUp={() => handleMouseUp("image14")}
                          onMouseLeave={() => handleMouseLeave("image14")}
                        >
                          {images.image14 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image14", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image14}
                                  scale={scale.image14}
                                  position={position.image14}
                                  rotation={rotation.image14}
                                  isProcessing={processingSlots.image14}
                                objectFit="cover"
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image14", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image14", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image14")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image14", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image14", fileInputRef14)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) =>
                                openImageSourceModal("image14", e)
                              }
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                            >
                              Select Image
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef14}
                            onChange={(e) => handleImageChange("image14", e)}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[180px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                        onMouseEnter={() => setHoveredSlot("image15")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image15");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image15")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image15", e)}
                          onMouseUp={() => handleMouseUp("image15")}
                          onMouseLeave={() => handleMouseLeave("image15")}
                        >
                          {images.image15 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image15", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image15}
                                  scale={scale.image15}
                                  position={position.image15}
                                  rotation={rotation.image15}
                                  isProcessing={processingSlots.image15}
                                objectFit="cover"
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image15", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image15", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image15")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image15", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image15", fileInputRef15)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) =>
                                openImageSourceModal("image15", e)
                              }
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                            >
                              Select Image
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef15}
                            onChange={(e) => handleImageChange("image15", e)}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[180px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                        onMouseEnter={() => setHoveredSlot("image16")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image16");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image16")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image16", e)}
                          onMouseUp={() => handleMouseUp("image16")}
                          onMouseLeave={() => handleMouseLeave("image16")}
                        >
                          {images.image16 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image16", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image16}
                                  scale={scale.image16}
                                  position={position.image16}
                                  rotation={rotation.image16}
                                  isProcessing={processingSlots.image16}
                                objectFit="cover"
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image16", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image16", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image16")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image16", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image16", fileInputRef16)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) =>
                                openImageSourceModal("image16", e)
                              }
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                            >
                              Select Image
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef16}
                            onChange={(e) => handleImageChange("image16", e)}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {/* LAYER 1: Outer Slot Container */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[180px] bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                        onMouseEnter={() => setHoveredSlot("image17")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          if (e.altKey) return;
                          e.stopPropagation();
                          setActiveSlot("image17");
                        }}
                      >
                        {/* Canva-Style Box Indicator */}
                        <BoxIndicator isVisible={isSlotActive("image17")} />

                        {/* LAYER 2: Middle Mouse Event Container */}
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image17", e)}
                          onMouseUp={() => handleMouseUp("image17")}
                          onMouseLeave={() => handleMouseLeave("image17")}
                        >
                          {images.image17 ? (
                            <>
                              {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image17", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image17}
                                  scale={scale.image17}
                                  position={position.image17}
                                  rotation={rotation.image17}
                                  isProcessing={processingSlots.image17}
                                objectFit="cover"
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image17", "in")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image17", "out")}
                                  className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image17")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={(e) =>
                                  openImageSourceModal("image17", e)
                                }
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Edit image"
                              >
                                <Pencil className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Delete Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete("image17", fileInputRef17)
                                }
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={(e) =>
                                openImageSourceModal("image17", e)
                              }
                              className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                            >
                              Select Image
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef17}
                            onChange={(e) => handleImageChange("image17", e)}
                            className="hidden"
                          />
                        </div>
                      </div>
                    </div>

                    {/* LAYER 1: Outer Slot Container */}
                    <div
                      data-image-slot="true"
                      className="w-full min-h-[250px] flex-1 bg-transparent place-self-center relative overflow-hidden group cursor-pointer z-10 shadow-[4px_4px_6px_rgba(0,0,0,0.85)] border-[3px] border-white"
                      onMouseEnter={() => setHoveredSlot("image18")}
                      onMouseLeave={() => setHoveredSlot(null)}
                      onClick={(e) => {
                        if (e.altKey) return;
                        e.stopPropagation();
                        setActiveSlot("image18");
                      }}
                    >
                      {/* Canva-Style Box Indicator */}
                      <BoxIndicator isVisible={isSlotActive("image18")} />

                      {/* LAYER 2: Middle Mouse Event Container */}
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image18", e)}
                        onMouseUp={() => handleMouseUp("image18")}
                        onMouseLeave={() => handleMouseLeave("image18")}
                      >
                        {images.image18 ? (
                          <>
                            {/* LAYER 3: Inner Drag Wrapper + ImageEditor */}
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image18", e)}
                            >
                              <ImageEditor
                                src={images.image18}
                                scale={scale.image18}
                                position={position.image18}
                                rotation={rotation.image18}
                                  isProcessing={processingSlots.image18}
                                objectFit="cover"
                              />
                            </div>

                            {/* Zoom Controls */}
                            <div className="absolute bottom-1 left-1 flex gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                              <button
                                type="button"
                                onClick={() => handleZoom("image18", "in")}
                                className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                title="Zoom In"
                              >
                                <ZoomIn className="w-4 h-4 text-gray-700" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleZoom("image18", "out")}
                                className="bg-white p-2 rounded-full shadow hover:bg-gray-100"
                                title="Zoom Out"
                              >
                                <ZoomOut className="w-4 h-4 text-gray-700" />
                              </button>
                            </div>

                            {/* Rotate */}
                            <button
                              type="button"
                              onClick={() => handleRotate("image18")}
                              className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={(e) =>
                                openImageSourceModal("image18", e)
                              }
                              className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Edit image"
                            >
                              <Pencil className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete("image18", fileInputRef18)
                              }
                              className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-4 h-4 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={(e) => openImageSourceModal("image18", e)}
                            className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                          >
                            Select Image
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          ref={fileInputRef18}
                          onChange={(e) => handleImageChange("image18", e)}
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Sub-column - Transparent over Full-Bleed White Background */}
                  <div
                    className="bg-transparent flex-1 flex flex-col justify-start relative"
                    style={{
                      marginTop: showBleed
                        ? "calc(-0.375in - 20px)"
                        : "calc(-0.25in - 20px)",
                      marginBottom: showBleed
                        ? "calc(-0.375in - 20px)"
                        : "calc(-0.25in - 20px)",
                      marginRight: "-20px",
                      paddingTop: showBleed
                        ? "calc(20px + 0.375in)"
                        : "calc(20px + 0.25in)",
                      paddingBottom: showBleed
                        ? "calc(20px + 0.375in)"
                        : "calc(20px + 0.25in)",
                      paddingLeft: "8px",
                      paddingRight: showBleed
                        ? "calc(0.375in + 20px)"
                        : "calc(0.25in + 20px)",
                    }}
                  >
                    <div
                      data-safezone-container="true"
                      className={`w-full flex flex-col gap-4 text-black text-[12px] leading-relaxed relative z-10 border-[3.5px] border-solid border-transparent rounded-lg p-2 transition-all duration-150 group/sec ${
                        lockedSections.details
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                    >
                      {/* Lock button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("details");
                        }}
                        className={`absolute top-1 right-1 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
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

                      {/* Price (Amount) */}
                      {!isFieldDeleted("priceAmount") && (
                        <DraggableBox
                          id="priceAmount"
                          position={fieldPositions.priceAmount}
                          onPositionChange={updateFieldPosition}
                          label="Price"
                          zoom={0.55}
                          disabled={lockedSections.details}
                          containerClassName="w-full"
                          onDelete={() =>
                            removeStandardField(
                              "priceAmount",
                              "Price",
                              amount,
                              "Page 3 - Price",
                              fieldStyles.amount,
                            )
                          }
                          deleteTitle="Remove Price"
                        >
                          <StyledInput
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("amount", s)}
                            inputStyle={fieldStyles.amount}
                            className="font-medium text-[#B3B394] text-left text-[28px] h-auto leading-[1.2] bg-transparent w-full focus:outline-none border-none placeholder-[#B3B394] placeholder:font-medium"
                            style={{ fontFamily: "TrajanProRegular, serif" }}
                            placeholder="$000,000"
                          />
                        </DraggableBox>
                      )}

                      {/* Left Detail Fields */}
                      <div className="space-y-2 text-[8px]">
                        {leftDetailFields.map((field) => (
                          <DraggableBox
                            key={field.id}
                            id={field.id}
                            position={fieldPositions[field.id]}
                            onPositionChange={updateFieldPosition}
                            label={
                              (field.title || "").replace(/[:]/g, "").slice(0, 15) ||
                              "Field"
                            }
                            zoom={0.55}
                            disabled={lockedSections.details}
                            containerClassName="w-full"
                            onDelete={() => removeDetailField(field.id)}
                            deleteTitle="Remove field"
                          >
                            <DetailFieldRow
                              field={field}
                              onTitleChange={(title) =>
                                updateDetailTitle(field.id, title)
                              }
                              onTitleStyleChange={(style) =>
                                updateDetailTitleStyle(field.id, style)
                              }
                              onValueChange={(val) =>
                                updateDetailValue(field.id, val)
                              }
                              onStyleChange={(style) =>
                                updateDetailStyle(field.id, style)
                              }
                            />
                          </DraggableBox>
                        ))}
                      </div>

                      {/* Right Detail Fields */}
                      <div className="space-y-2 text-[8px]">
                        {rightDetailFields.map((field) => (
                          <DraggableBox
                            key={field.id}
                            id={field.id}
                            position={fieldPositions[field.id]}
                            onPositionChange={updateFieldPosition}
                            label={
                              (field.title || "").replace(/[:]/g, "").slice(0, 15) ||
                              "Field"
                            }
                            zoom={0.55}
                            disabled={lockedSections.details}
                            containerClassName="w-full"
                            onDelete={() => removeDetailField(field.id)}
                            deleteTitle="Remove field"
                          >
                            <DetailFieldRow
                              field={field}
                              onTitleChange={(title) =>
                                updateDetailTitle(field.id, title)
                              }
                              onTitleStyleChange={(style) =>
                                updateDetailTitleStyle(field.id, style)
                              }
                              onValueChange={(val) =>
                                updateDetailValue(field.id, val)
                              }
                              onStyleChange={(style) =>
                                updateDetailStyle(field.id, style)
                              }
                            />
                          </DraggableBox>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </SafeZoneWrapper>
          </div>
        </div>
      </FontFolderProvider>
    );
  },
);

BcfpStandard7.displayName = "BcfpStandard7";

export default BcfpStandard7;
