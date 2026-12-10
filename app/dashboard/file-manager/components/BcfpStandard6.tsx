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
import ImageSourceModal from "./ImageSourceModal";
import FileManagerGallery from "./fileManagerGallery";
import { useFileManagerContext } from "../FileManagerContext";
import SafeZoneWrapper from "./SafeZoneWrapper";
import DraggableBox from "./DraggableBox";
import { DeletedDetailFieldItem } from "./DeletedFieldsPanel";

export interface BcfpStandard6Ref {
  exportToPayload: () => Promise<FeatureSheetPayload>;
  importFromPayload: (payload: FeatureSheetResponse) => void;
}

interface BcfpStandard6Props {
  orderData: Order | null;
  showBleed?: boolean;
  showGuide?: boolean;
}

// â”€â”€â”€ BoxIndicator â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

// â”€â”€â”€ DetailFieldRow â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Renders a single editable title + editable value input row.
// On hover: shows a âœ (edit title) and âœ• (remove) icon next to the title.
/** Helper to convert a font-family class/string to full CSS font-family value for inline styling */
function getFontFamilyCss(ff?: string): string | undefined {
  if (!ff) return undefined;
  const f = ff.toLowerCase();
  if (f.includes("alexandria")) return "Alexandria, sans-serif";
  if (f.includes("raleway")) return "Raleway, sans-serif";
  if (
    f.includes("acaslonproregular") ||
    f.includes("caslon-regular") ||
    (f.includes("caslon") && f.includes("regular"))
  )
    return "ACaslonProRegular, serif";
  if (f.includes("acaslonpro") || f.includes("caslon"))
    return "ACaslonPro, serif";
  if (f.includes("bickhamscript") || f.includes("bickham"))
    return "BickhamScript, cursive";
  if (
    f.includes("gothicbold") ||
    f.includes("gothic bold") ||
    f.includes("gothic-bold")
  )
    return "GothicBold, sans-serif";
  if (f.includes("gothicregular") || f.includes("gothic"))
    return "GothicRegular, sans-serif";
  if (
    f.includes("trajanproregular") ||
    (f.includes("trajan") && f.includes("regular"))
  )
    return "TrajanProRegular, serif";
  if (f.includes("trajanpro") || f.includes("trajan"))
    return "TrajanPro, serif";
  if (f.includes("arialbold") || f.includes("arial bold"))
    return "ArialBold, sans-serif";
  if (f.includes("arial")) return "Arial, sans-serif";
  return ff;
}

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

const DetailFieldRow: React.FC<DetailFieldRowProps> = ({
  field,
  onTitleChange,
  onTitleStyleChange,
  onValueChange,
  onStyleChange,
}) => {
  const effectiveTitleStyle: TextStyle = {
    fontSize: field.titleStyle?.fontSize || "10px",
    fontWeight: field.titleStyle?.fontWeight || "bold",
    fontFamily: field.titleStyle?.fontFamily || "TrajanProRegular, serif",
    color: field.titleStyle?.color,
    textAlign: field.titleStyle?.textAlign,
  };

  const effectiveValueStyle: TextStyle = {
    fontSize: field.style?.fontSize || "10px",
    fontWeight: field.style?.fontWeight || "normal",
    fontFamily: field.style?.fontFamily || "Raleway, sans-serif",
    color: field.style?.color,
    textAlign: field.style?.textAlign,
  };

  return (
    <div className="relative">
      {/* Title row */}
      <div className="flex items-center gap-1 relative">
        <StyledInput
          value={field.title}
          onChange={(e) => onTitleChange(e.target.value)}
          onChangeStyle={onTitleStyleChange}
          inputStyle={effectiveTitleStyle}
          className="font-bold text-[#00B9F2] text-[10px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 uppercase"
          style={{
            fontFamily: "TrajanProRegular, serif",
            fontWeight: "bold",
          }}
          placeholder="ENTER TITLE HERE"
        />
      </div>

      {/* Value input */}
      <StyledInput
        value={field.value}
        onChange={(e) => onValueChange(e.target.value)}
        onChangeStyle={onStyleChange}
        inputStyle={effectiveValueStyle}
        className="font-normal text-[10px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-normal"
        style={{
          fontFamily: "Raleway, sans-serif",
          fontWeight: "normal",
        }}
        placeholder={DETAIL_FIELD_PLACEHOLDERS[field.id] || "Enter details here"}
      />
    </div>
  );
};
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const DETAIL_FIELD_PLACEHOLDERS: Record<string, string> = {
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

// Default detail fields â€” defined at module scope to avoid recreation per render
const DEFAULT_DETAIL_TITLE_STYLE: TextStyle = {
  fontSize: "10px",
  fontWeight: "bold",
  fontFamily: "TrajanProRegular, serif",
};

const DEFAULT_DETAIL_VALUE_STYLE: TextStyle = {
  fontSize: "10px",
  fontWeight: "normal",
  fontFamily: "Raleway, sans-serif",
};

const DEFAULT_LEFT_DETAIL_FIELDS: DetailField[] = [
  { id: "byLawRestrictions", title: "BY-LAW RESTRICTIONS:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
  { id: "maintFees", title: "MAINT. FEES:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
  { id: "maintFeesInclude", title: "MAINT. FEES INCLUDE:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
  { id: "featuresIncluded", title: "FEATURES INCLUDED:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
];

const DEFAULT_RIGHT_DETAIL_FIELDS: DetailField[] = [
  { id: "siteInfluences", title: "SITE INFLUENCES:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
  { id: "amenities", title: "AMENITIES:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
  { id: "view", title: "VIEW:", value: "", titleStyle: DEFAULT_DETAIL_TITLE_STYLE, style: DEFAULT_DETAIL_VALUE_STYLE },
];

const STANDARD_FIELD_IDS = new Set([
  "addressCode",
  "roadName",
  "roadLabelBefore",
  "roadLabelAfter",
  "cityLine",
  "contactName",
  "contactBrokerage",
  "contactPhone",
  "contactEmail",
  "contactDisclaimer",
  "priceAmount",
  "propertyDescription",
  "specBedroom",
  "specBathroom",
  "specSqft",
  "specBuiltYear",
]);

const BcfpStandard6 = forwardRef<BcfpStandard6Ref, BcfpStandard6Props>(
  ({ orderData, showBleed: propShowBleed, showGuide: propShowGuide }, ref) => {
    const {
      formData,
      updateFormData,
      setRestoreDetailFieldHandler,
      setRestoreAllDetailFieldsHandler,
    } = useFileManagerContext();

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
          const newDeletedDetailFields = [
            ...prevDetail.filter((f) => f.id !== id),
            deletedItem,
          ];
          updateFormData({
            deletedStandardFieldIds: newDeletedStandard,
            deletedDetailFields: newDeletedDetailFields,
          });
          return newDeletedDetailFields;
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
            section: "Page 4 - Left Column",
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
            section: "Page 4 - Right Column",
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

        // 2. Otherwise handle Page 4 detail field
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

    // Register restore handlers with context so top-level panel can trigger them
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
    const [companyName, setCompanyName] = useState("");
    const [roadName, setRoadName] = useState("");
    const [cityLine, setCityLine] = useState("");
    const [contactLabel, setContactLabel] = useState("Contact:");
    const [phoneLabel, setPhoneLabel] = useState("PHONE:");
    const [emailLabel, setEmailLabel] = useState("Email:");
    const [bedroomLabel, setBedroomLabel] = useState("BEDROOM");
    const [bathroomLabel, setBathroomLabel] = useState("BATHROOM");
    const [sqftLabel, setSqftLabel] = useState("SQ FT");
    const [builtYearLabel, setBuiltYearLabel] = useState("BUILT IN");
    const [roadLabelBefore, setRoadLabelBefore] = useState("");
    const [roadLabelAfter, setRoadLabelAfter] = useState("");
    const [disclaimerText, setDisclaimerText] = useState(
      "All information deemed reliable but not guaranteed and should be independently verified. All properties are subject to prior sale, change or withdrawal. Neither listing broker(s) nor BC Floor Plans shall be responsible for any typographical errors, misinformation, misprints and shall be held totally harmless.",
    );
    const [showBleedState] = useState(true);
    const [showGuideState] = useState(true);

    const showBleed =
      propShowBleed !== undefined ? propShowBleed : showBleedState;
    const showGuide =
      propShowGuide !== undefined ? propShowGuide : showGuideState;
    const [fieldStyles, setFieldStyles] = useState<Record<string, TextStyle>>({
      roadName: {
        fontSize: "40px",
        fontWeight: "100",
        fontFamily: "ACaslonProRegular, serif",
      },
      addressCode: {
        fontSize: "40px",
        fontWeight: "100",
        fontFamily: "ACaslonProRegular, serif",
      },
      roadLabelBefore: {
        fontSize: "40px",
        fontWeight: "100",
        fontFamily: "ACaslonProRegular, serif",
      },
      roadLabelAfter: {
        fontSize: "40px",
        fontWeight: "100",
        fontFamily: "ACaslonProRegular, serif",
      },
      cityLine: {
        fontSize: "20px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      amount: {
        fontSize: "40px",
        fontWeight: "500",
        fontFamily: "TrajanProRegular, serif",
        textAlign: "center",
      },
      contactLabel: {
        fontSize: "18px",
        fontWeight: "normal",
        fontFamily: "TrajanProRegular, serif",
      },
      fullName: {
        fontSize: "18px",
        fontWeight: "normal",
        fontFamily: "TrajanProRegular, serif",
      },
      companyName: {
        fontSize: "16px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      phoneLabel: {
        fontSize: "16px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      number: {
        fontSize: "16px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      emailLabel: {
        fontSize: "16px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      email: {
        fontSize: "16px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      description: {
        fontSize: "14px",
        fontWeight: "normal",
        fontFamily: "Arial, sans-serif",
      },
      bedroom: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      bedroomLabel: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      bathroom: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      bathroomLabel: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      sqft: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      sqftLabel: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      builtYearLabel: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
      builtYear: {
        fontSize: "22px",
        fontWeight: "500",
        fontFamily: "TrajanPro, serif",
      },
    });

    const updateFieldStyle = (field: string, style: TextStyle) =>
      setFieldStyles((prev) => ({ ...prev, [field]: style }));

    // --- Canva-Style Field Positions State ---
    const [fieldPositions, setFieldPositions] = useState<
      Record<string, { x: number; y: number }>
    >({});

    const updateFieldPosition = (id: string, pos: { x: number; y: number }) => {
      setFieldPositions((prev) => ({ ...prev, [id]: pos }));
    };

    // --- Section Drag Locking State (Default: Unlocked / Open) ---
    const [lockedSections, setLockedSections] = useState<
      Record<string, boolean>
    >({
      address: false,
      contact: false,
      price: false,
      description: false,
      specs: false,
      details: false,
    });

    const toggleSectionLock = (section: string) => {
      setLockedSections((prev) => ({ ...prev, [section]: !prev[section] }));
    };

    // --- imageSettings State ---
    interface ImageSettingOptions {
      showBorder: boolean;
      showShadow: boolean;
    }

    const [imageSettings, setImageSettings] = useState<
      Record<string, ImageSettingOptions>
    >(() => ({
      image7: { showBorder: true, showShadow: true },
      image16: { showBorder: true, showShadow: true },
      ...(formData.imageSettings || {}),
    }));

    const toggleImageSetting = (
      key: string,
      setting: keyof ImageSettingOptions,
    ) => {
      setImageSettings((prev) => {
        const current = prev[key] || { showBorder: true, showShadow: true };
        return {
          ...prev,
          [key]: {
            ...current,
            [setting]: !current[setting],
          },
        };
      });
    };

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
    const [processingSlots, setProcessingSlots] = useState<
      Record<string, boolean>
    >({});
    const [deletedImageSlots, setDeletedImageSlots] = useState<string[]>([]);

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

    const [showImageSourceModal, setShowImageSourceModal] = useState(false);
    const [currentImageSlot, setCurrentImageSlot] = useState<string | null>(
      null,
    );
    const [showGallery, setShowGallery] = useState(false);

    // Box Indicator active & hover states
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

    const hasImportedPayloadRef = useRef(false);

    // Auto-populate from orderData and context
    useEffect(() => {
      let resolvedAgentLogo: string | null = null;
      if (orderData && !hasImportedPayloadRef.current) {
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

          if (prop.suite) setNumber(prop.suite.toString());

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

          const propPhotos: string[] = (
            (prop as any).property_photos ||
            (prop as any).photos ||
            (orderData as any).property_photos ||
            []
          )
            .map(
              (p: any) =>
                p.variant_urls?.print ||
                p.variant_urls?.landing ||
                p.url ||
                p.storage_path,
            )
            .filter(Boolean);

          if (propPhotos.length > 0) {
            setImages((prev) => {
              const next = { ...prev };
              let idx = 0;
              const photoSlots = [
                "image1",
                "image2",
                "image3",
                "image4",
                "image5",
                "image6",
                "image8",
                "image9",
                "image10",
                "image11",
                "image12",
                "image13",
                "image14",
                "image15",
              ] as const;
              photoSlots.forEach((slotKey) => {
                if (!next[slotKey] && idx < propPhotos.length) {
                  next[slotKey] = propPhotos[idx++];
                }
              });
              return next;
            });
          }
        }

        if (agent) {
          if (agent.first_name || agent.last_name)
            setFullName(
              `${agent.first_name || ""} ${agent.last_name || ""}`.trim(),
            );
          if (agent.email) setEmail(agent.email);
          if (agent.company_name) setPropertyName(agent.company_name);
        }
        setCompanyName(agent?.company_name ?? "");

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
            image7: prev.image7 || agentLogo,
            image16: prev.image16 || agentLogo,
          }));
        }
      }
      if (formData) {
        const s = (val: any) =>
          typeof val === "string" ? val : val?.value || "";

        // Restore detailFields from context (supports editable titles + removal)
        if (
          formData.leftDetailFields &&
          Array.isArray(formData.leftDetailFields)
        ) {
          setLeftDetailFields(formData.leftDetailFields as DetailField[]);
        }
        if (
          formData.rightDetailFields &&
          Array.isArray(formData.rightDetailFields)
        ) {
          setRightDetailFields(formData.rightDetailFields as DetailField[]);
        }
        if (
          formData.deletedStandardFieldIds &&
          Array.isArray(formData.deletedStandardFieldIds)
        ) {
          setDeletedStandardFieldIds(
            formData.deletedStandardFieldIds as string[],
          );
        }
        if (
          formData.deletedDetailFields &&
          Array.isArray(formData.deletedDetailFields)
        ) {
          setDeletedDetailFields(formData.deletedDetailFields as any[]);
        }

        if (formData.bedroom) setBedroom(s(formData.bedroom));
        if (formData.bathroom) setBathroom(s(formData.bathroom));
        if (formData.sqft) setSqft(s(formData.sqft));
        if (formData.builtYear) setBuiltYear(s(formData.builtYear));
        if (formData.description) setDescription(s(formData.description));
        if (formData.fullName) setFullName(s(formData.fullName));
        if (formData.email) setEmail(s(formData.email));
        if (formData.propertyName) setPropertyName(s(formData.propertyName));
        if (formData.companyName) setCompanyName(s(formData.companyName));
        if (formData.amount) setAmount(s(formData.amount));
        if (formData.number) setNumber(s(formData.number));
        if (formData.addressCode) setAddressCode(s(formData.addressCode));
        if (formData.roadName) setRoadName(s(formData.roadName));
        if (formData.cityLine) setCityLine(s(formData.cityLine));
        if (formData.contactLabel) setContactLabel(s(formData.contactLabel));
        if (formData.phoneLabel) setPhoneLabel(s(formData.phoneLabel));
        if (formData.emailLabel) setEmailLabel(s(formData.emailLabel));
        if (formData.bedroomLabel)
          setBedroomLabel(s(formData.bedroomLabel).replace(/\s*(?:•|â€¢)\s*$/, ""));
        if (formData.bathroomLabel)
          setBathroomLabel(s(formData.bathroomLabel).replace(/\s*(?:•|â€¢)\s*$/, ""));
        if (formData.sqftLabel)
          setSqftLabel(s(formData.sqftLabel).replace(/\s*(?:•|â€¢)\s*$/, ""));
        if (formData.builtYearLabel)
          setBuiltYearLabel(s(formData.builtYearLabel));
        if (formData.roadLabelBefore)
          setRoadLabelBefore(s(formData.roadLabelBefore));
        if (formData.roadLabelAfter)
          setRoadLabelAfter(s(formData.roadLabelAfter));
        if (formData.disclaimerText)
          setDisclaimerText(s(formData.disclaimerText));

        if (formData.images) {
          const loadedImages = formData.images as typeof images;
          const deletedSet = new Set<string>(
            (formData as any).deletedImageSlots || deletedImageSlots || [],
          );
          const logoUrl = loadedImages.image7 || loadedImages.image16 || null;
          setImages((prev) => {
            const next = { ...prev };
            (Object.keys(loadedImages) as Array<keyof typeof images>).forEach(
              (k) => {
                if (loadedImages[k]) {
                  next[k] = loadedImages[k];
                }
              },
            );
            const effectiveLogo = logoUrl || resolvedAgentLogo;
            if (!deletedSet.has("image7") && !next.image7 && effectiveLogo) {
              next.image7 = effectiveLogo;
            }
            if (!deletedSet.has("image16") && !next.image16 && effectiveLogo) {
              next.image16 = effectiveLogo;
            }
            return next;
          });
        }
        if (formData.imageScales) {
          const loadedScales = formData.imageScales as typeof scale;
          const logoScale = loadedScales.image7 || loadedScales.image16 || 1;
          setScale((prev) => ({
            ...prev,
            ...loadedScales,
            image7: logoScale,
            image16: logoScale,
          }));
        }
        if (formData.imagePositions) {
          const loadedPositions = formData.imagePositions as typeof position;
          const logoPos = loadedPositions.image7 ||
            loadedPositions.image16 || { x: 0, y: 0 };
          setPosition((prev) => ({
            ...prev,
            ...loadedPositions,
            image7: logoPos,
            image16: logoPos,
          }));
        }
        if (formData.imageRotations) {
          const loadedRotations =
            formData.imageRotations as unknown as typeof rotation;
          const logoRot =
            loadedRotations.image7 || loadedRotations.image16 || 0;
          setRotation((prev) => ({
            ...prev,
            ...loadedRotations,
            image7: logoRot,
            image16: logoRot,
          }));
        }
        if (formData.fieldPositions) {
          setFieldPositions(
            formData.fieldPositions as Record<string, { x: number; y: number }>,
          );
        }
        if (formData.imageSettings) {
          setImageSettings((prev) => ({
            ...prev,
            ...(formData.imageSettings as Record<string, ImageSettingOptions>),
          }));
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orderData]);

    // Update context when local state changes
    useEffect(() => {
      updateFormData({
        imageSettings,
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
        companyName,
        amount,
        number,
        addressCode,
        roadName,
        cityLine,
        contactLabel,
        phoneLabel,
        emailLabel,
        bedroomLabel,
        bathroomLabel,
        sqftLabel,
        builtYearLabel,
        roadLabelBefore,
        roadLabelAfter,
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
      companyName,
      amount,
      number,
      addressCode,
      roadName,
      cityLine,
      contactLabel,
      phoneLabel,
      emailLabel,
      bedroomLabel,
      bathroomLabel,
      sqftLabel,
      builtYearLabel,
      roadLabelBefore,
      roadLabelAfter,
      disclaimerText,
      images,
      scale,
      position,
      rotation,
      fieldPositions,
      imageSettings,
      updateFormData,
    ]);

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
      const isLogo = key === "image7" || key === "image16";

      setPosition((prev) => {
        const newPos = { x: prev[key].x + dx, y: prev[key].y + dy };
        if (isLogo) {
          return { ...prev, image7: newPos, image16: newPos };
        }
        return { ...prev, [key]: newPos };
      });
      lastPosition.current[key] = { x: e.clientX, y: e.clientY };
      if (isLogo) {
        lastPosition.current.image7 = { x: e.clientX, y: e.clientY };
        lastPosition.current.image16 = { x: e.clientX, y: e.clientY };
      }
    };

    const handleMouseUp = (key: keyof typeof images) =>
      setDragging((prev) => ({ ...prev, [key]: false }));
    const handleMouseLeave = (key: keyof typeof images) =>
      setDragging((prev) => ({ ...prev, [key]: false }));

    const handleZoom = (key: keyof typeof images, direction: "in" | "out") => {
      const isLogo = key === "image7" || key === "image16";
      setScale((prev) => {
        const targetKey = isLogo ? "image7" : key;
        const newScale = Math.min(
          Math.max(
            direction === "in" ? prev[targetKey] + 0.1 : prev[targetKey] - 0.1,
            0.1,
          ),
          5,
        );
        if (isLogo) {
          return { ...prev, image7: newScale, image16: newScale };
        }
        return { ...prev, [key]: newScale };
      });
    };

    const handleRotate = (key: keyof typeof images) => {
      const isLogo = key === "image7" || key === "image16";
      setRotation((prev) => {
        const targetKey = isLogo ? "image7" : key;
        const newRot = (prev[targetKey] + 90) % 360;
        if (isLogo) {
          return { ...prev, image7: newRot, image16: newRot };
        }
        return { ...prev, [key]: newRot };
      });
    };

    const handleDelete = (
      key: keyof typeof images,
      ref: React.RefObject<HTMLInputElement | null>,
    ) => {
      const isLogo = key === "image7" || key === "image16";
      if (isLogo) {
        setDeletedImageSlots((prev) => {
          const next = new Set(prev);
          next.add("image7");
          next.add("image16");
          return Array.from(next);
        });
        setImages((prev) => ({ ...prev, image7: null, image16: null }));
        setScale((prev) => ({ ...prev, image7: 1, image16: 1 }));
        setPosition((prev) => ({
          ...prev,
          image7: { x: 0, y: 0 },
          image16: { x: 0, y: 0 },
        }));
        setRotation((prev) => ({ ...prev, image7: 0, image16: 0 }));
        if (fileInputRef7.current) fileInputRef7.current.value = "";
        if (fileInputRef16.current) fileInputRef16.current.value = "";
      } else {
        setDeletedImageSlots((prev) =>
          prev.includes(String(key)) ? prev : [...prev, String(key)],
        );
        setImages((prev) => ({ ...prev, [key]: null }));
        setScale((prev) => ({ ...prev, [key]: 1 }));
        setPosition((prev) => ({ ...prev, [key]: { x: 0, y: 0 } }));
        setRotation((prev) => ({ ...prev, [key]: 0 }));
        if (ref.current) ref.current.value = "";
      }
    };

    const handleImageChange = (
      key: keyof typeof images,
      e: React.ChangeEvent<HTMLInputElement>,
    ) => {
      if (e.target.files && e.target.files[0]) {
        const newUrl = URL.createObjectURL(e.target.files[0]);
        const isLogo = key === "image7" || key === "image16";
        if (isLogo) {
          setDeletedImageSlots((prev) =>
            prev.filter((s) => s !== "image7" && s !== "image16"),
          );
          setImages((prev) => ({ ...prev, image7: newUrl, image16: newUrl }));
          setScale((prev) => ({ ...prev, image7: 1, image16: 1 }));
          setPosition((prev) => ({
            ...prev,
            image7: { x: 0, y: 0 },
            image16: { x: 0, y: 0 },
          }));
          setRotation((prev) => ({ ...prev, image7: 0, image16: 0 }));
        } else {
          setDeletedImageSlots((prev) => prev.filter((s) => s !== String(key)));
          setImages((prev) => ({
            ...prev,
            [key]: newUrl,
          }));
          setScale((prev) => ({ ...prev, [key]: 1 }));
        }
      }
    };

    const handleImageSourceSelect = (source: "local" | "gallery") => {
      setShowImageSourceModal(false);

      if (source === "local") {
        switch (currentImageSlot) {
          case "image1":
            fileInputRef1.current?.click();
            break;
          case "image2":
            fileInputRef2.current?.click();
            break;
          case "image3":
            fileInputRef3.current?.click();
            break;
          case "image4":
            fileInputRef4.current?.click();
            break;
          case "image5":
            fileInputRef5.current?.click();
            break;
          case "image6":
            fileInputRef6.current?.click();
            break;
          case "image7":
            fileInputRef7.current?.click();
            break;
          case "image8":
            fileInputRef8.current?.click();
            break;
          case "image9":
            fileInputRef9.current?.click();
            break;
          case "image10":
            fileInputRef10.current?.click();
            break;
          case "image11":
            fileInputRef11.current?.click();
            break;
          case "image12":
            fileInputRef12.current?.click();
            break;
          case "image13":
            fileInputRef13.current?.click();
            break;
          case "image14":
            fileInputRef14.current?.click();
            break;
          case "image15":
            fileInputRef15.current?.click();
            break;
          case "image16":
            fileInputRef16.current?.click();
            break;
          case "image17":
            fileInputRef17.current?.click();
            break;
          case "image18":
            fileInputRef18.current?.click();
            break;
          default:
            break;
        }
      } else if (source === "gallery") {
        setShowGallery(true);
      }
    };

    const handleGalleryImageSelect = (imageUrl: string) => {
      if (!currentImageSlot) return;
      const isLogo =
        currentImageSlot === "image7" || currentImageSlot === "image16";
      if (isLogo) {
        setDeletedImageSlots((prev) =>
          prev.filter((s) => s !== "image7" && s !== "image16"),
        );
        setImages((prev) => ({ ...prev, image7: imageUrl, image16: imageUrl }));
        setScale((prev) => ({ ...prev, image7: 1, image16: 1 }));
        setPosition((prev) => ({
          ...prev,
          image7: { x: 0, y: 0 },
          image16: { x: 0, y: 0 },
        }));
        setRotation((prev) => ({ ...prev, image7: 0, image16: 0 }));
      } else {
        setDeletedImageSlots((prev) =>
          prev.filter((s) => s !== currentImageSlot),
        );
        setImages((prev) => ({ ...prev, [currentImageSlot]: imageUrl }));
        setScale((prev) => ({
          ...prev,
          [currentImageSlot as keyof typeof scale]: 1,
        }));
      }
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
        const payload = await featureSheetService.buildPayload({
          orderUuid: orderData?.uuid || "",
          templateKey: "BCFPStandard6",
          uploadedBy: "admin",
          type: "template",
          primaryColor: "#376173",
          offeredAtPrice: {
            value: amount,
            style: fieldStyles.amount || ({} as TextStyle),
          },
          realtorName: {
            value: fullName,
            style: fieldStyles.fullName || ({} as TextStyle),
          },
          emailLink: {
            value: email,
            style: fieldStyles.email || ({} as TextStyle),
          },
          companyName: {
            value: companyName || propertyName,
            style:
              fieldStyles.companyName ||
              fieldStyles.propertyName ||
              ({} as TextStyle),
          },
          propertyNotesTitle: {
            value: roadName,
            style: fieldStyles.roadName || ({} as TextStyle),
          },
          propertyNotesDescription: {
            value: description,
            style: fieldStyles.description || ({} as TextStyle),
          },
          expandedDetail1Title: leftDetailFields.find(
            (f) => f.id === "byLawRestrictions",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "byLawRestrictions",
                )!.title,
                style:
                  leftDetailFields.find((f) => f.id === "byLawRestrictions")!
                    .titleStyle || ({} as TextStyle),
              }
            : undefined,
          expandedDetail1Description: leftDetailFields.find(
            (f) => f.id === "byLawRestrictions",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "byLawRestrictions",
                )!.value,
                style:
                  leftDetailFields.find((f) => f.id === "byLawRestrictions")!
                    .style || ({} as TextStyle),
              }
            : undefined,
          expandedDetail2Title: leftDetailFields.find(
            (f) => f.id === "maintFees",
          )
            ? {
                value: leftDetailFields.find((f) => f.id === "maintFees")!
                  .title,
                style:
                  leftDetailFields.find((f) => f.id === "maintFees")!
                    .titleStyle || ({} as TextStyle),
              }
            : undefined,
          expandedDetail2Description: leftDetailFields.find(
            (f) => f.id === "maintFees",
          )
            ? {
                value: leftDetailFields.find((f) => f.id === "maintFees")!
                  .value,
                style:
                  leftDetailFields.find((f) => f.id === "maintFees")!.style ||
                  ({} as TextStyle),
              }
            : undefined,
          expandedDetail3Title: leftDetailFields.find(
            (f) => f.id === "maintFeesInclude",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "maintFeesInclude",
                )!.title,
                style:
                  leftDetailFields.find((f) => f.id === "maintFeesInclude")!
                    .titleStyle || ({} as TextStyle),
              }
            : undefined,
          expandedDetail3Description: leftDetailFields.find(
            (f) => f.id === "maintFeesInclude",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "maintFeesInclude",
                )!.value,
                style:
                  leftDetailFields.find((f) => f.id === "maintFeesInclude")!
                    .style || ({} as TextStyle),
              }
            : undefined,
          expandedDetail4Title: leftDetailFields.find(
            (f) => f.id === "featuresIncluded",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "featuresIncluded",
                )!.title,
                style:
                  leftDetailFields.find((f) => f.id === "featuresIncluded")!
                    .titleStyle || ({} as TextStyle),
              }
            : undefined,
          expandedDetail4Description: leftDetailFields.find(
            (f) => f.id === "featuresIncluded",
          )
            ? {
                value: leftDetailFields.find(
                  (f) => f.id === "featuresIncluded",
                )!.value,
                style:
                  leftDetailFields.find((f) => f.id === "featuresIncluded")!
                    .style || ({} as TextStyle),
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
            bedroom: {
              value: bedroom,
              style: fieldStyles.bedroom || ({} as TextStyle),
            },
            bathroom: {
              value: bathroom,
              style: fieldStyles.bathroom || ({} as TextStyle),
            },
            sqft: { value: sqft, style: fieldStyles.sqft || ({} as TextStyle) },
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
            disclaimerText: {
              value: disclaimerText,
              style: fieldStyles.disclaimerText || ({} as TextStyle),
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
        if (state.companyName) {
          setPropertyName(s(state.companyName));
          setCompanyName(s(state.companyName));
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
        } else if (
          !rawOtherDetails._leftDetailFields &&
          rawOtherDetails._detailFields &&
          Array.isArray(rawOtherDetails._detailFields)
        ) {
          const all = rawOtherDetails._detailFields as DetailField[];
          setLeftDetailFields(
            all.filter((f) =>
              [
                "byLawRestrictions",
                "maintFees",
                "maintFeesInclude",
                "featuresIncluded",
              ].includes(f.id),
            ),
          );
          setRightDetailFields(
            all.filter((f) =>
              ["siteInfluences", "amenities", "view"].includes(f.id),
            ),
          );
        } else {
          const reconstructedLeft: DetailField[] = [];
          const reconstructedRight: DetailField[] = [];

          const addField = (
            targetList: DetailField[],
            id: string,
            defaultTitle: string,
            val: any,
            titleRaw: any,
          ) => {
            const titleStr =
              typeof titleRaw === "string"
                ? titleRaw
                : titleRaw?.value || defaultTitle;
            const titleStyle =
              typeof titleRaw === "object"
                ? (titleRaw as any)?.style
                : undefined;
            const valStr = typeof val === "string" ? val : val?.value || "";
            const style = (val as any)?.style as TextStyle | undefined;
            targetList.push({
              id,
              title: titleStr,
              value: valStr,
              ...(style ? { style } : {}),
              ...(titleStyle ? { titleStyle } : {}),
            });
          };

          if (state.expandedDetail1Description !== undefined)
            addField(
              reconstructedLeft,
              "byLawRestrictions",
              "BY-LAW RESTRICTIONS:",
              state.expandedDetail1Description,
              (payload.content as any).expandedDetail1Title,
            );
          if (state.expandedDetail2Description !== undefined)
            addField(
              reconstructedLeft,
              "maintFees",
              "MAINT. FEES:",
              state.expandedDetail2Description,
              (payload.content as any).expandedDetail2Title,
            );
          if (state.expandedDetail3Description !== undefined)
            addField(
              reconstructedLeft,
              "maintFeesInclude",
              "MAINT. FEES INCLUDE:",
              state.expandedDetail3Description,
              (payload.content as any).expandedDetail3Title,
            );
          if (state.expandedDetail4Description !== undefined)
            addField(
              reconstructedLeft,
              "featuresIncluded",
              "FEATURES INCLUDED:",
              state.expandedDetail4Description,
              (payload.content as any).expandedDetail4Title,
            );

          if (state.keyHighlights) {
            const sfVal = Array.isArray(state.keyHighlights)
              ? state.keyHighlights.map((h) => s(h)).join("\n")
              : s(state.keyHighlights);
            const sfTitle =
              s((payload.content as any).keyHighlightLabel) ||
              "SITE INFLUENCES:";
            reconstructedRight.push({
              id: "siteInfluences",
              title: sfTitle,
              value: sfVal,
            });
          }

          if (rawOtherDetails.amenities) {
            const f = rawOtherDetails.amenities;
            reconstructedRight.push({
              id: "amenities",
              title: f.title || "AMENITIES:",
              value: s(f),
              ...(f.style ? { style: f.style } : {}),
            });
          }
          if (rawOtherDetails.view) {
            const f = rawOtherDetails.view;
            reconstructedRight.push({
              id: "view",
              title: f.title || "VIEW:",
              value: s(f),
              ...(f.style ? { style: f.style } : {}),
            });
          }

          if (reconstructedLeft.length > 0)
            setLeftDetailFields(reconstructedLeft);
          if (reconstructedRight.length > 0)
            setRightDetailFields(reconstructedRight);
        }

        if (state.otherDetails) {
          const details = state.otherDetails as Record<string, any>;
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
          if (details.bedroomLabel) setBedroomLabel(s(details.bedroomLabel).replace(/\s*(?:•|â€¢)\s*$/, ""));
          if (details.bathroomLabel) setBathroomLabel(s(details.bathroomLabel).replace(/\s*(?:•|â€¢)\s*$/, ""));
          if (details.sqftLabel) setSqftLabel(s(details.sqftLabel).replace(/\s*(?:•|â€¢)\s*$/, ""));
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
          if (details.disclaimerText)
            setDisclaimerText(s(details.disclaimerText));
        }

        const styles: Record<string, TextStyle> = {};
        const c = payload.content;
        const st = (f: any) => (f as StyledTextField)?.style;

        if (st(c.offeredAtPrice)) styles.amount = st(c.offeredAtPrice);
        if (st(c.realtorName)) styles.fullName = st(c.realtorName);
        if (st(c.emailLink)) styles.email = st(c.emailLink);
        if (st(c.companyName)) {
          const compStyle = st(c.companyName)!;
          const normalizedCompStyle =
            compStyle.fontSize === "20px" && compStyle.fontWeight === "600"
              ? {
                  ...compStyle,
                  fontSize: "16px",
                  fontWeight: "normal",
                  fontFamily: "Arial, sans-serif",
                }
              : compStyle;
          styles.propertyName = normalizedCompStyle;
          styles.companyName = normalizedCompStyle;
        }
        if (st(c.propertyNotesTitle))
          styles.roadName = st(c.propertyNotesTitle);
        if (st(c.propertyNotesDescription))
          styles.description = st(c.propertyNotesDescription);

        const od = c.otherDetails as Record<string, any>;
        if (od) {
          if (st(od.bedroom)) styles.bedroom = st(od.bedroom);
          if (st(od.bathroom)) styles.bathroom = st(od.bathroom);
          if (st(od.sqft)) styles.sqft = st(od.sqft);
          if (st(od.builtYear)) styles.builtYear = st(od.builtYear);
          if (st(od.number)) styles.number = st(od.number);
          if (st(od.addressCode)) styles.addressCode = st(od.addressCode);
          if (st(od.cityLine)) styles.cityLine = st(od.cityLine);
          if (st(od.contactLabel)) styles.contactLabel = st(od.contactLabel);
          if (st(od.phoneLabel)) styles.phoneLabel = st(od.phoneLabel);
          if (st(od.emailLabel)) styles.emailLabel = st(od.emailLabel);
          if (st(od.bedroomLabel)) styles.bedroomLabel = st(od.bedroomLabel);
          if (st(od.bathroomLabel)) styles.bathroomLabel = st(od.bathroomLabel);
          if (st(od.sqftLabel)) styles.sqftLabel = st(od.sqftLabel);
          if (st(od.builtYearLabel))
            styles.builtYearLabel = st(od.builtYearLabel);
          if (st(od.roadLabelBefore))
            styles.roadLabelBefore = st(od.roadLabelBefore);
          if (st(od.roadLabelAfter))
            styles.roadLabelAfter = st(od.roadLabelAfter);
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

        if (state.images) {
          const loadedImages = state.images as unknown as typeof images;
          const logoUrl =
            loadedImages.image7 ||
            loadedImages.image16 ||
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
                ...(logoUrl ? { image7: logoUrl, image16: logoUrl } : {}),
              },
              sProcessing,
              sDeleted,
            ),
          );
        } else if (defaultAgentLogo) {
          setImages((prev) => ({
            ...prev,
            image7: prev.image7 || defaultAgentLogo,
            image16: prev.image16 || defaultAgentLogo,
          }));
        }
        if (state.imageScales) {
          const loadedScales = state.imageScales as unknown as typeof scale;
          const logoScale = loadedScales.image7 || loadedScales.image16 || 1;
          setScale((prev) => ({
            ...prev,
            ...loadedScales,
            image7: logoScale,
            image16: logoScale,
          }));
        }
        if (state.imagePositions) {
          const loadedPositions =
            state.imagePositions as unknown as typeof position;
          const logoPos = loadedPositions.image7 ||
            loadedPositions.image16 || { x: 0, y: 0 };
          setPosition((prev) => ({
            ...prev,
            ...loadedPositions,
            image7: logoPos,
            image16: logoPos,
          }));
        }
        if (state.imageRotations) {
          const loadedRotations =
            state.imageRotations as unknown as typeof rotation;
          const logoRot =
            loadedRotations.image7 || loadedRotations.image16 || 0;
          setRotation((prev) => ({
            ...prev,
            ...loadedRotations,
            image7: logoRot,
            image16: logoRot,
          }));
        }
        if (rawOtherDetails.fieldPositions) {
          setFieldPositions(
            rawOtherDetails.fieldPositions as Record<
              string,
              { x: number; y: number }
            >,
          );
        } else if (payload.fieldPositions) {
          setFieldPositions(
            payload.fieldPositions as Record<string, { x: number; y: number }>,
          );
        }
        if (rawOtherDetails._lockedSections) {
          setLockedSections((prev) => ({
            ...prev,
            ...(rawOtherDetails._lockedSections as Record<string, boolean>),
          }));
        }
      },
    }));

    return (
      <FontFolderProvider value="BcfpStandard6">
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

        <div className="w-full relative flex flex-col items-center justify-center font-alexandria pb-8 pt-0 gap-0">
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

          {/* pdf-page 1 */}
          <div
            className="flex items-stretch pdf-page bg-white shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
            style={{
              width: showBleed ? "17.25in" : "17in",
              height: showBleed ? "11.25in" : "11in",
              zoom: 0.55,
              margin: "0 auto",
              marginBottom: "40px",
            }}
          >
            {/* Page 1 Footer Background Gradient in parent bleed container for edge-to-edge coverage */}
            <div
              className="absolute bottom-0 left-0 right-0 h-[130px] pointer-events-none z-0"
              style={{
                background:
                  "linear-gradient(90deg, #00B9F2 0%, #0097C9 39%, #028DBD 52%, #186C9B 89%, #226392 100%)",
              }}
            />

            <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
              <div className="w-full h-full flex flex-col justify-between font-alexandria">
                <div className="w-full flex flex-1 min-h-0 justify-center font-alexandria">
                  {/* Page 1 Left Column */}
                  <div className="w-1/2 bg-white flex flex-col relative h-full">
                    {/* image1 */}
                    <div
                      data-image-slot="true"
                      className="w-full h-full place-self-center relative overflow-hidden group cursor-pointer"
                      onMouseEnter={() => setHoveredSlot("image1")}
                      onMouseLeave={() => setHoveredSlot(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlot("image1");
                      }}
                    >
                      <BoxIndicator isVisible={isSlotActive("image1")} />
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image1", e)}
                        onMouseUp={() => handleMouseUp("image1")}
                        onMouseLeave={() => handleMouseLeave("image1")}
                      >
                        {images.image1 ? (
                          <>
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image1", e)}
                            >
                              <ImageEditor
                                src={images.image1}
                                scale={scale.image1}
                                position={position.image1}
                                rotation={rotation.image1}
                                objectFit="cover"
                                isProcessing={processingSlots.image1}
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
                              className="absolute top-24 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => openImageSourceModal("image1")}
                              className="absolute top-24 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                              className="absolute top-24 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-4 h-4 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={() => openImageSourceModal("image1")}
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
                  </div>

                  {/* Page 1 Right Column â€” Expanded to outer right edge of bleed container */}
                  <div
                    className="bg-[#376173] flex flex-col relative shrink-0"
                    style={{
                      width: showBleed
                        ? "calc(50% + 0.375in)"
                        : "calc(50% + 0.25in)",
                      marginRight: showBleed ? "-0.375in" : "-0.25in",
                    }}
                  >
                    <div
                      data-safezone-container="true"
                      className={`flex w-full flex-col justify-center relative z-[19] items-center pt-[26px] pb-1 border-[3.5px] border-solid border-transparent rounded-lg px-2 transition-all duration-150 group/sec ${
                        lockedSections.address
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)] hover:bg-[#8B3DFF]/5"
                      }`}
                    >
                      {/* Lock / Unlock Toggle Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("address");
                        }}
                        className={`absolute top-2 right-2 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.address
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.address
                            ? "Unlock Address Section (enable dragging)"
                            : "Lock Address Section (disable dragging)"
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

                      {(!isFieldDeleted("roadName") ||
                        !isFieldDeleted("addressCode") ||
                        !isFieldDeleted("roadLabelBefore") ||
                        !isFieldDeleted("roadLabelAfter")) && (
                        <div className="text-[40px] font-thin leading-none mt-0 text-[#00B9F2] flex items-center justify-center gap-2 whitespace-nowrap flex-nowrap shrink-0">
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
                                className="font-thin text-[40px] h-auto min-w-[2ch] w-auto leading-[1.2] mt-0 bg-transparent text-[#00B9F2] text-left focus:outline-none border-none placeholder-[#00B9F2] placeholder:font-thin whitespace-nowrap"
                                style={{
                                  fontFamily: "ACaslonProRegular, serif",
                                  fontWeight: 100,
                                }}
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
                                className="font-thin text-[40px] h-auto leading-[1.2] bg-transparent text-[#226292] text-left min-w-[1ch] w-auto focus:outline-none border-none placeholder-gray-300 placeholder:font-thin whitespace-nowrap"
                                style={{
                                  fontFamily: "ACaslonProRegular, serif",
                                  fontWeight: 100,
                                }}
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
                                className="font-thin text-[40px] h-auto leading-[1.2] bg-transparent text-[#226292] text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-thin whitespace-nowrap"
                                style={{
                                  fontFamily: "ACaslonProRegular, serif",
                                  fontWeight: 100,
                                }}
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
                                className="font-thin text-[40px] h-auto leading-[1.2] bg-transparent text-[#226292] text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-thin whitespace-nowrap"
                                style={{
                                  fontFamily: "ACaslonProRegular, serif",
                                  fontWeight: 100,
                                }}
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
                          label="City"
                          zoom={0.55}
                          className="text-[#2C2E35] text-[10px] w-full"
                          disabled={lockedSections.address}
                          onDelete={() =>
                            removeStandardField(
                              "cityLine",
                              "City Line",
                              cityLine || "BRIGHOUSE SOUTH, RICHMOND",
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
                            className="text-[#2C2E35] text-[20px] font-normal h-auto leading-[1.2] bg-transparent text-center w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-normal"
                            style={{
                              fontFamily: "Arial, sans-serif",
                              fontWeight: "normal",
                            }}
                            placeholder="BRIGHOUSE SOUTH, RICHMOND"
                          />
                        </DraggableBox>
                      )}

                      {/* image7 */}
                      <div
                        data-image-slot="true"
                        {...(!images.image7
                          ? { "data-html2canvas-ignore": "true" }
                          : {})}
                        className="absolute bottom-[-110px] left-[50px] group z-10 cursor-pointer"
                        onMouseEnter={() => setHoveredSlot("image7")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image7");
                        }}
                      >
                        <div
                          className={`w-[160px] h-[90px] relative overflow-hidden flex items-center justify-center transition-all ${
                            (imageSettings.image7?.showBorder ?? true)
                              ? "border border-gray-200 p-1 bg-white"
                              : "bg-transparent"
                          } ${
                            (imageSettings.image7?.showShadow ?? true)
                              ? "shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                              : ""
                          }`}
                        >
                          <BoxIndicator isVisible={isSlotActive("image7")} />
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image7", e)}
                            onMouseUp={() => handleMouseUp("image7")}
                            onMouseLeave={() => handleMouseLeave("image7")}
                          >
                            {images.image7 ? (
                              <>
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
                                objectFit="contain"
                                isProcessing={processingSlots.image7}
                                  />
                                </div>

                                {/* Top-Left Border & Shadow Toggles */}
                                <div
                                  data-html2canvas-ignore="true"
                                  className="absolute top-1 left-1 z-20 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleImageSetting("image7", "showBorder");
                                    }}
                                    className={`p-1.5 rounded-full shadow text-xs transition-colors ${
                                      (imageSettings.image7?.showBorder ?? true)
                                        ? "bg-[#8B3DFF] text-white"
                                        : "bg-white text-gray-700 hover:bg-gray-100"
                                    }`}
                                    title={
                                      (imageSettings.image7?.showBorder ?? true)
                                        ? "Transparent Background"
                                        : "Solid Background"
                                    }
                                  >
                                    <Square className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleImageSetting("image7", "showShadow");
                                    }}
                                    className={`p-1.5 rounded-full shadow text-xs transition-colors ${
                                      (imageSettings.image7?.showShadow ?? true)
                                        ? "bg-[#8B3DFF] text-white"
                                        : "bg-white text-gray-700 hover:bg-gray-100"
                                    }`}
                                    title={
                                      (imageSettings.image7?.showShadow ?? true)
                                        ? "Hide Shadow"
                                        : "Show Shadow"
                                    }
                                  >
                                    <Layers className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto z-10">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image7", "in")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-3 h-3 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image7", "out")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom Out"
                                  >
                                    <ZoomOut className="w-3 h-3 text-gray-700" />
                                  </button>
                                </div>

                                {/* Rotate */}
                                <button
                                  type="button"
                                  onClick={() => handleRotate("image7")}
                                  className="absolute top-1 right-[50px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                  title="Rotate image"
                                >
                                  <RotateCw className="w-3 h-3 text-gray-700" />
                                </button>

                                {/* Edit Button */}
                                <button
                                  type="button"
                                  onClick={() => openImageSourceModal("image7")}
                                  className="absolute top-1 right-7 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Edit image"
                                >
                                  <Pencil className="w-3 h-3 text-gray-700" />
                                </button>

                                {/* Delete Button */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDelete("image7", fileInputRef7)
                                  }
                                  className="absolute top-0 right-1 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                  title="Delete image"
                                >
                                  <Trash className="w-3 h-3 text-red-500" />
                                </button>
                              </>
                            ) : (
                              <div
                                data-html2canvas-ignore="true"
                                onClick={() => openImageSourceModal("image7")}
                                className="w-full h-full bg-gray-100 text-gray-500 text-[11px] font-semibold flex items-center justify-center cursor-pointer border border-dashed border-gray-300 hover:bg-gray-200 transition-colors"
                              >
                                Select Logo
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

                    <svg
                      className="absolute top-0 left-0 w-full z-[18]"
                      height="193"
                      viewBox="0 0 648 193"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      preserveAspectRatio="none"
                    >
                      <mask
                        id="mask0_125_1511"
                        className="absolute top-0 right-0 left-0"
                        maskUnits="userSpaceOnUse"
                        x="0"
                        y="70"
                        width="648"
                        height="123"
                      >
                        <path
                          d="M0 128.56V152.86C7.9 161.46 75.7 226.86 284.2 169.96C507.1 109.16 647.2 160.66 647.2 160.66V159.36L648 136.96V88.2596L2 70.5596L0 128.56Z"
                          fill="white"
                        />
                      </mask>
                      <g mask="url(#mask0_125_1511)">
                        <path
                          d="M673.274 40.7318L0.604411 20.1799L-25.274 867.187L647.396 887.739L673.274 40.7318Z"
                          fill="url(#paint0_linear_125_1511)"
                        />
                      </g>
                      <path
                        d="M648 141.354C648 141.354 506.181 93.772 285.49 160.644C64.8 227.517 0 150.356 0 150.356V1.52588e-05H648V140.068"
                        fill="white"
                      />
                      <defs>
                        <linearGradient
                          id="paint0_linear_125_1511"
                          x1="645.986"
                          y1="208.835"
                          x2="-1.93693"
                          y2="189.039"
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop stopColor="#00B9F2" />
                          <stop offset="0.391667" stopColor="#0097C9" />
                          <stop offset="0.515476" stopColor="#028DBD" />
                          <stop offset="0.892857" stopColor="#1B6C9B" />
                          <stop offset="1" stopColor="#226392" />
                        </linearGradient>
                      </defs>
                    </svg>

                    {/* image2 */}
                    <div
                      data-image-slot="true"
                      className="w-full h-[605px] mt-0 place-self-center relative overflow-hidden group cursor-pointer"
                      onMouseEnter={() => setHoveredSlot("image2")}
                      onMouseLeave={() => setHoveredSlot(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlot("image2");
                      }}
                    >
                      <BoxIndicator isVisible={isSlotActive("image2")} />
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image2", e)}
                        onMouseUp={() => handleMouseUp("image2")}
                        onMouseLeave={() => handleMouseLeave("image2")}
                      >
                        {images.image2 ? (
                          <>
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image2", e)}
                            >
                              <ImageEditor
                                src={images.image2}
                                scale={scale.image2}
                                position={position.image2}
                                rotation={rotation.image2}
                                objectFit="cover"
                                isProcessing={processingSlots.image2}
                              />
                            </div>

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
                              className="absolute top-24 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => openImageSourceModal("image2")}
                              className="absolute top-24 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                              className="absolute top-24 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-4 h-4 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={() => openImageSourceModal("image2")}
                            className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                          >
                            Select Image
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

                    {/* 4 Bottom Grid Photos (image3, image4, image5, image6) */}
                    <div className="grid grid-cols-4 gap-[3px] py-[3px] bg-white">
                      {/* image3 */}
                      <div
                        data-image-slot="true"
                        className="h-full relative group overflow-hidden cursor-pointer"
                        onMouseEnter={() => setHoveredSlot("image3")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image3");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image3")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image3", e)}
                          onMouseUp={() => handleMouseUp("image3")}
                          onMouseLeave={() => handleMouseLeave("image3")}
                        >
                          {images.image3 ? (
                            <>
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image3", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image3}
                                  scale={scale.image3}
                                  position={position.image3}
                                  rotation={rotation.image3}
                                objectFit="cover"
                                isProcessing={processingSlots.image3}
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image3", "in")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image3", "out")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image3")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => openImageSourceModal("image3")}
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={() => openImageSourceModal("image3")}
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

                      {/* image4 */}
                      <div
                        data-image-slot="true"
                        className="h-[170px] relative group overflow-hidden cursor-pointer"
                        onMouseEnter={() => setHoveredSlot("image4")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image4");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image4")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image4", e)}
                          onMouseUp={() => handleMouseUp("image4")}
                          onMouseLeave={() => handleMouseLeave("image4")}
                        >
                          {images.image4 ? (
                            <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image4}
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image4", "in")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image4", "out")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image4")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => openImageSourceModal("image4")}
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={() => openImageSourceModal("image4")}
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

                      {/* image5 */}
                      <div
                        data-image-slot="true"
                        className="h-[170px] relative group overflow-hidden cursor-pointer"
                        onMouseEnter={() => setHoveredSlot("image5")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image5");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image5")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image5", e)}
                          onMouseUp={() => handleMouseUp("image5")}
                          onMouseLeave={() => handleMouseLeave("image5")}
                        >
                          {images.image5 ? (
                            <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image5}
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image5", "in")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image5", "out")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image5")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => openImageSourceModal("image5")}
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={() => openImageSourceModal("image5")}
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

                      {/* image6 */}
                      <div
                        data-image-slot="true"
                        className="h-[170px] relative group overflow-hidden cursor-pointer"
                        onMouseEnter={() => setHoveredSlot("image6")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image6");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image6")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image6", e)}
                          onMouseUp={() => handleMouseUp("image6")}
                          onMouseLeave={() => handleMouseLeave("image6")}
                        >
                          {images.image6 ? (
                            <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image6}
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image6", "in")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image6", "out")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image6")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => openImageSourceModal("image6")}
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={() => openImageSourceModal("image6")}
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
                    </div>
                  </div>
                </div>

                {/* Bottom Contact Footer Bar */}
                <div
                  className="flex h-[130px] px-[40px] shrink-0 relative z-20"
                  style={{
                    marginLeft: showBleed ? "-0.375in" : "-0.25in",
                    marginRight: showBleed ? "-0.375in" : "-0.25in",
                    background:
                      "linear-gradient(90deg, #00B9F2 0%, #0097C9 39%, #028DBD 52%, #186C9B 89%, #226392 100%)",
                  }}
                >
                  {/* Agency Logo Card Overlay (image16) */}
                  <div
                    data-image-slot="true"
                    {...(!images.image16
                      ? { "data-html2canvas-ignore": "true" }
                      : {})}
                    className="absolute left-[44%] -translate-x-1/2 top-[-40px] z-30 group cursor-pointer"
                    onMouseEnter={() => setHoveredSlot("image16")}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveSlot("image16");
                    }}
                  >
                    <div
                      className={`w-[160px] h-[90px] relative overflow-hidden flex items-center justify-center transition-all ${
                        (imageSettings.image16?.showBorder ?? true)
                          ? "border border-gray-200 p-1 bg-white"
                          : "bg-transparent"
                      } ${
                        (imageSettings.image16?.showShadow ?? true)
                          ? "shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                          : ""
                      }`}
                    >
                      <BoxIndicator isVisible={isSlotActive("image16")} />
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image16", e)}
                        onMouseUp={() => handleMouseUp("image16")}
                        onMouseLeave={() => handleMouseLeave("image16")}
                      >
                        {images.image16 ? (
                          <>
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image16", e)}
                            >
                              <ImageEditor
                                src={images.image16}
                                scale={scale.image16}
                                position={position.image16}
                                rotation={rotation.image16}
                                objectFit="contain"
                                isProcessing={processingSlots.image16}
                              />
                            </div>

                            {/* Top-Left Border & Shadow Toggles */}
                            <div
                              data-html2canvas-ignore="true"
                              className="absolute top-1 left-1 z-20 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleImageSetting("image16", "showBorder");
                                }}
                                className={`p-1.5 rounded-full shadow text-xs transition-colors ${
                                  (imageSettings.image16?.showBorder ?? true)
                                    ? "bg-[#8B3DFF] text-white"
                                    : "bg-white text-gray-700 hover:bg-gray-100"
                                }`}
                                title={
                                  (imageSettings.image16?.showBorder ?? true)
                                    ? "Transparent Background"
                                    : "Solid Background"
                                }
                              >
                                <Square className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleImageSetting("image16", "showShadow");
                                }}
                                className={`p-1.5 rounded-full shadow text-xs transition-colors ${
                                  (imageSettings.image16?.showShadow ?? true)
                                    ? "bg-[#8B3DFF] text-white"
                                    : "bg-white text-gray-700 hover:bg-gray-100"
                                }`}
                                title={
                                  (imageSettings.image16?.showShadow ?? true)
                                    ? "Hide Shadow"
                                    : "Show Shadow"
                                }
                              >
                                <Layers className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Zoom Controls */}
                            <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto z-10">
                              <button
                                type="button"
                                onClick={() => handleZoom("image16", "in")}
                                className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                title="Zoom In"
                              >
                                <ZoomIn className="w-3 h-3 text-gray-700" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleZoom("image16", "out")}
                                className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                title="Zoom Out"
                              >
                                <ZoomOut className="w-3 h-3 text-gray-700" />
                              </button>
                            </div>

                            {/* Rotate */}
                            <button
                              type="button"
                              onClick={() => handleRotate("image16")}
                              className="absolute top-1 right-[50px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-3 h-3 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => openImageSourceModal("image16")}
                              className="absolute top-1 right-7 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Edit image"
                            >
                              <Pencil className="w-3 h-3 text-gray-700" />
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete("image16", fileInputRef16)
                              }
                              className="absolute top-1 right-1 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-3 h-3 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={() => openImageSourceModal("image16")}
                            className="w-full h-full bg-gray-100 text-gray-500 text-[11px] font-semibold flex items-center justify-center cursor-pointer border border-dashed border-gray-300 hover:bg-gray-200 transition-colors"
                          >
                            Select Logo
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
                  </div>

                  <div
                    data-safezone-container="true"
                    style={{ width: "calc(44% - 125px)" }}
                    className={`shrink-0 py-[10px] relative flex flex-col justify-center border-[3.5px] border-solid border-transparent rounded-lg p-2.5 transition-all duration-150 group/sec ${
                      lockedSections.contact
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)]"
                    }`}
                  >
                    {/* Lock / Unlock Toggle Button */}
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
                          ? "Unlock Contact Section (enable dragging)"
                          : "Lock Contact Section (disable dragging)"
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

                    <div className="text-white leading-none text-left w-full">
                      <div>
                        {(!isFieldDeleted("contactName") ||
                          !isFieldDeleted("contactBrokerage")) && (
                          <div className="font-semibold text-[20px] flex items-center gap-3 w-full">
                            {!isFieldDeleted("contactName") && (
                              <DraggableBox
                                id="contactName"
                                position={fieldPositions.contactName}
                                onPositionChange={updateFieldPosition}
                                label="Contact"
                                zoom={0.55}
                                containerClassName="w-auto shrink-0"
                                disabled={lockedSections.contact}
                                onDelete={() =>
                                  removeStandardField(
                                    "contactName",
                                    "Contact Name",
                                    fullName || "FIRSTNAME LASTNAME",
                                    "Page 1 - Contact",
                                    fieldStyles.fullName,
                                  )
                                }
                                deleteTitle="Remove Contact Name"
                              >
                                <div className="flex items-center gap-1.5 w-full">
                                  <StyledInput
                                    value={contactLabel}
                                    onChange={(e) =>
                                      setContactLabel(e.target.value)
                                    }
                                    onChangeStyle={(s) =>
                                      updateFieldStyle("contactLabel", s)
                                    }
                                    inputStyle={fieldStyles.contactLabel}
                                    className="text-[18px] font-normal h-auto leading-[1.2] bg-transparent text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-normal whitespace-nowrap"
                                    style={{
                                      fontFamily: "TrajanProRegular, serif",
                                      fontWeight: "normal",
                                    }}
                                    placeholder="Contact:"
                                    wrapperClassName="w-auto shrink-0"
                                  />
                                  <StyledInput
                                    value={fullName}
                                    onChange={(e) =>
                                      setFullName(e.target.value)
                                    }
                                    onChangeStyle={(s) =>
                                      updateFieldStyle("fullName", s)
                                    }
                                    inputStyle={fieldStyles.fullName}
                                    className="text-[18px] font-normal h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-normal"
                                    style={{
                                      fontFamily: "TrajanProRegular, serif",
                                      fontWeight: "normal",
                                    }}
                                    placeholder="FIRSTNAME LASTNAME"
                                    wrapperClassName="w-auto shrink-0"
                                  />
                                </div>
                              </DraggableBox>
                            )}

                            {!isFieldDeleted("contactBrokerage") && (
                              <DraggableBox
                                id="contactBrokerage"
                                position={fieldPositions.contactBrokerage}
                                onPositionChange={updateFieldPosition}
                                label="Brokerage"
                                zoom={0.55}
                                containerClassName="flex-1 min-w-0"
                                disabled={lockedSections.contact}
                                onDelete={() =>
                                  removeStandardField(
                                    "contactBrokerage",
                                    "Brokerage",
                                    companyName || "MACDONALD Realty",
                                    "Page 1 - Contact",
                                    fieldStyles.companyName,
                                  )
                                }
                                deleteTitle="Remove Brokerage"
                              >
                                <StyledInput
                                  value={companyName}
                                  onChange={(e) =>
                                    setCompanyName(e.target.value)
                                  }
                                  onChangeStyle={(s) =>
                                    updateFieldStyle("companyName", s)
                                  }
                                  inputStyle={fieldStyles.companyName}
                                  className="text-[16px] font-normal h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-normal"
                                  style={{
                                    fontFamily: "Arial, sans-serif",
                                    fontWeight: "normal",
                                  }}
                                  placeholder="MACDONALD  Realty"
                                />
                              </DraggableBox>
                            )}
                          </div>
                        )}

                        {(!isFieldDeleted("contactPhone") ||
                          !isFieldDeleted("contactEmail")) && (
                          <div className="font-semibold text-[20px] flex items-center gap-3 mt-3 w-full">
                            {!isFieldDeleted("contactPhone") && (
                              <DraggableBox
                                id="contactPhone"
                                position={fieldPositions.contactPhone}
                                onPositionChange={updateFieldPosition}
                                label="Phone"
                                zoom={0.55}
                                containerClassName="w-auto shrink-0"
                                disabled={lockedSections.contact}
                                onDelete={() =>
                                  removeStandardField(
                                    "contactPhone",
                                    "Phone",
                                    number || "604.000.0000",
                                    "Page 1 - Contact",
                                    fieldStyles.number,
                                  )
                                }
                                deleteTitle="Remove Phone"
                              >
                                <div className="flex items-center gap-1.5 w-full">
                                  <StyledInput
                                    value={phoneLabel}
                                    onChange={(e) =>
                                      setPhoneLabel(e.target.value)
                                    }
                                    onChangeStyle={(s) =>
                                      updateFieldStyle("phoneLabel", s)
                                    }
                                    inputStyle={fieldStyles.phoneLabel}
                                    className="text-[16px] font-normal h-auto leading-[1.2] bg-transparent text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-normal uppercase whitespace-nowrap"
                                    style={{
                                      fontFamily: "Arial, sans-serif",
                                      fontWeight: "normal",
                                    }}
                                    placeholder="PHONE:"
                                    wrapperClassName="w-auto shrink-0"
                                  />
                                  <StyledInput
                                    value={number}
                                    onChange={(e) => setNumber(e.target.value)}
                                    onChangeStyle={(s) =>
                                      updateFieldStyle("number", s)
                                    }
                                    inputStyle={fieldStyles.number}
                                    className="font-normal text-[16px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-normal"
                                    style={{
                                      fontFamily: "Arial, sans-serif",
                                      fontWeight: "normal",
                                    }}
                                    placeholder="604.000.0000"
                                    wrapperClassName="w-auto shrink-0"
                                  />
                                </div>
                              </DraggableBox>
                            )}

                            {!isFieldDeleted("contactEmail") && (
                              <DraggableBox
                                id="contactEmail"
                                position={fieldPositions.contactEmail}
                                onPositionChange={updateFieldPosition}
                                label="Email"
                                zoom={0.55}
                                containerClassName="flex-1 min-w-0"
                                disabled={lockedSections.contact}
                                onDelete={() =>
                                  removeStandardField(
                                    "contactEmail",
                                    "Email",
                                    email || "Enter email here",
                                    "Page 1 - Contact",
                                    fieldStyles.email,
                                  )
                                }
                                deleteTitle="Remove Email"
                              >
                                <div className="flex items-center gap-1.5 w-full">
                                  <StyledInput
                                    value={emailLabel}
                                    onChange={(e) =>
                                      setEmailLabel(e.target.value)
                                    }
                                    onChangeStyle={(s) =>
                                      updateFieldStyle("emailLabel", s)
                                    }
                                    inputStyle={fieldStyles.emailLabel}
                                    className="text-[16px] font-normal h-auto leading-[1.2] bg-transparent text-left focus:outline-none border-none placeholder-gray-300 placeholder:font-normal whitespace-nowrap"
                                    style={{
                                      fontFamily: "Arial, sans-serif",
                                      fontWeight: "normal",
                                    }}
                                    placeholder="Email:"
                                    wrapperClassName="w-auto shrink-0"
                                  />
                                  <StyledInput
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    onChangeStyle={(s) =>
                                      updateFieldStyle("email", s)
                                    }
                                    inputStyle={fieldStyles.email}
                                    className="font-normal text-[16px] h-auto leading-[1.2] bg-transparent text-left w-full focus:outline-none border-none placeholder-gray-300 placeholder:font-normal"
                                    style={{
                                      fontFamily: "Arial, sans-serif",
                                      fontWeight: "normal",
                                    }}
                                    placeholder="Enter email here"
                                    wrapperClassName="flex-1 min-w-0"
                                  />
                                </div>
                              </DraggableBox>
                            )}
                          </div>
                        )}
                      </div>

                      {!isFieldDeleted("contactDisclaimer") && (
                        <DraggableBox
                          id="contactDisclaimer"
                          position={fieldPositions.contactDisclaimer}
                          onPositionChange={updateFieldPosition}
                          label="Disclaimer"
                          zoom={0.55}
                          containerClassName="mt-4"
                          disabled={lockedSections.contact}
                          onDelete={() =>
                            removeStandardField(
                              "contactDisclaimer",
                              "Disclaimer",
                              "All information deemed reliable...",
                              "Page 1 - Contact",
                            )
                          }
                          deleteTitle="Remove Disclaimer"
                        >
                          <div className="text-start font-light flex w-full items-start gap-1">
                            <div
                              style={{
                                fontSize:
                                  fieldStyles.disclaimerText?.fontSize || "8px",
                                fontWeight:
                                  fieldStyles.disclaimerText?.fontWeight ||
                                  "300",
                                fontFamily:
                                  getFontFamilyCss(
                                    fieldStyles.disclaimerText?.fontFamily,
                                  ) || "inherit",
                                color:
                                  fieldStyles.disclaimerText?.color ||
                                  "inherit",
                                textAlign:
                                  (fieldStyles.disclaimerText
                                    ?.textAlign as any) || "left",
                                lineHeight: 1.2,
                              }}
                              className="text-[8px] font-light bg-transparent text-left w-full border-none select-none"
                            >
                              {disclaimerText}
                            </div>
                            <span className="flex mt-1 shrink-0">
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
                        </DraggableBox>
                      )}
                    </div>
                  </div>
                  <div
                    data-safezone-container="true"
                    className={`w-1/2 ml-auto text-center text-[30px] text-white content-center border-[3.5px] border-solid border-transparent rounded-lg p-2 transition-all duration-150 relative group/sec ${
                      lockedSections.price
                        ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                        : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)]"
                    }`}
                  >
                    {/* Lock / Unlock Toggle Button */}
                    <button
                      type="button"
                      data-html2canvas-ignore="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSectionLock("price");
                      }}
                      className={`absolute top-2 right-2 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                        lockedSections.price
                          ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                          : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                      }`}
                      title={
                        lockedSections.price
                          ? "Unlock Price Section (enable dragging)"
                          : "Lock Price Section (disable dragging)"
                      }
                    >
                      {lockedSections.price ? (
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

                    {!isFieldDeleted("priceAmount") && (
                      <DraggableBox
                        id="priceAmount"
                        position={fieldPositions.priceAmount}
                        onPositionChange={updateFieldPosition}
                        label="Price"
                        zoom={0.55}
                        disabled={lockedSections.price}
                        onDelete={() =>
                          removeStandardField(
                            "priceAmount",
                            "Listing Price",
                            amount || "$000,000",
                            "Page 1 - Price",
                            fieldStyles.amount,
                          )
                        }
                        deleteTitle="Remove Listing Price"
                      >
                        <StyledInput
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          onChangeStyle={(s) => updateFieldStyle("amount", s)}
                          inputStyle={fieldStyles.amount}
                          className="font-medium text-center text-[40px] h-auto leading-[1.2] bg-transparent w-full focus:outline-none border-none placeholder-white placeholder:font-medium"
                          style={{
                            fontFamily: "TrajanProRegular, serif",
                            fontWeight: 500,
                          }}
                          placeholder="$000,000"
                        />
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

          {/* pdf-page 2 */}
          <div
            className="flex items-stretch pdf-page bg-white shadow-[0_10px_25px_rgba(0,0,0,0.15)] relative overflow-hidden"
            style={{
              width: showBleed ? "17.25in" : "17in",
              height: showBleed ? "11.25in" : "11in",
              zoom: 0.55,
              margin: "0 auto",
              marginBottom: "40px",
            }}
          >
            {/* Page 2 Background SVGs placed in parent bleed container for edge-to-edge coverage */}
            <div className="absolute top-20 left-0 right-0 h-[123px] pointer-events-none z-0">
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 648 123"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                preserveAspectRatio="none"
              >
                <mask
                  id="mask0_146_14"
                  maskUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width="648"
                  height="123"
                >
                  <path
                    d="M0 58.5596V82.8596C7.9 91.4596 75.7 156.86 284.2 99.9596C507.1 39.1596 647.2 90.6596 647.2 90.6596V89.3596L648 66.9596V18.2596L2 0.559631L0 58.5596Z"
                    fill="white"
                  />
                </mask>
                <g mask="url(#mask0_146_14)">
                  <path
                    d="M656 95C656 95 540 19.5 291.5 77.5001C43.0002 135.5 1.90296 53.7173 1.90296 53.7173L1.90295 85C1.90295 85 79.2658 175.406 306.5 95C371.5 72 656 95 656 95Z"
                    fill="url(#paint0_linear_146_14)"
                  />
                </g>
                <defs>
                  <linearGradient
                    id="paint0_linear_146_14"
                    x1="629.705"
                    y1="29.4826"
                    x2="7.43761"
                    y2="10.4706"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#00B9F2" />
                    <stop offset="0.391667" stopColor="#0097C9" />
                    <stop offset="0.515476" stopColor="#028DBD" />
                    <stop offset="0.892857" stopColor="#1B6C9B" />
                    <stop offset="1" stopColor="#226392" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div className="w-full absolute bottom-0 left-0 right-0 z-0 pointer-events-none h-[325px]">
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 1242 255"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                preserveAspectRatio="none"
              >
                <mask
                  id="mask0_146_3734"
                  maskUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width="1242"
                  height="255"
                >
                  <path
                    d="M694.6 58.8C271.7 203.1 0 100.4 0 100.4V103.2V254.5H1241.6V81C1241.6 81 1181.2 0 1001 0C923 0 822.4 15.2 694.6 58.8Z"
                    fill="white"
                  />
                </mask>
                <g mask="url(#mask0_146_3734)">
                  <path
                    d="M0 254.5H1242V-555.5H0V254.5Z"
                    fill="url(#paint0_linear_146_3734)"
                  />
                </g>
                <defs>
                  <linearGradient
                    id="paint0_linear_146_3734"
                    x1="0"
                    y1="-0.0199854"
                    x2="1241.58"
                    y2="-0.0199854"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#00B9F2" />
                    <stop offset="0.391667" stopColor="#0097C9" />
                    <stop offset="0.515476" stopColor="#028DBD" />
                    <stop offset="0.892857" stopColor="#1B6C9B" />
                    <stop offset="1" stopColor="#226392" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            {/* Page 2 background SVGs placed outside SafeZoneWrapper for full edge-to-edge bleed coverage */}
            <div className="absolute top-20 left-0 right-0 h-[123px] pointer-events-none z-0">
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 648 123"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                preserveAspectRatio="none"
              >
                <mask
                  id="mask0_146_14"
                  maskUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width="648"
                  height="123"
                >
                  <path
                    d="M0 58.5596V82.8596C7.9 91.4596 75.7 156.86 284.2 99.9596C507.1 39.1596 647.2 90.6596 647.2 90.6596V89.3596L648 66.9596V18.2596L2 0.559631L0 58.5596Z"
                    fill="white"
                  />
                </mask>
                <g mask="url(#mask0_146_14)">
                  <path
                    d="M656 95C656 95 540 19.5 291.5 77.5001C43.0002 135.5 1.90296 53.7173 1.90296 53.7173L1.90295 85C1.90295 85 79.2658 175.406 306.5 95C371.5 72 656 95 656 95Z"
                    fill="url(#paint0_linear_146_14)"
                  />
                </g>
                <defs>
                  <linearGradient
                    id="paint0_linear_146_14"
                    x1="629.705"
                    y1="29.4826"
                    x2="7.43761"
                    y2="10.4706"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#00B9F2" />
                    <stop offset="0.391667" stopColor="#0097C9" />
                    <stop offset="0.515476" stopColor="#028DBD" />
                    <stop offset="0.892857" stopColor="#1B6C9B" />
                    <stop offset="1" stopColor="#226392" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div className="w-full absolute bottom-0 left-0 right-0 z-0 pointer-events-none h-[325px]">
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 1242 255"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                preserveAspectRatio="none"
              >
                <mask
                  id="mask0_146_3734"
                  maskUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width="1242"
                  height="255"
                >
                  <path
                    d="M694.6 58.8C271.7 203.1 0 100.4 0 100.4V103.2V254.5H1241.6V81C1241.6 81 1181.2 0 1001 0C923 0 822.4 15.2 694.6 58.8Z"
                    fill="white"
                  />
                </mask>
                <g mask="url(#mask0_146_3734)">
                  <path
                    d="M0 254.5H1242V-555.5H0V254.5Z"
                    fill="url(#paint0_linear_146_3734)"
                  />
                </g>
                <defs>
                  <linearGradient
                    id="paint0_linear_146_3734"
                    x1="0"
                    y1="-0.0199854"
                    x2="1241.58"
                    y2="-0.0199854"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#00B9F2" />
                    <stop offset="0.391667" stopColor="#0097C9" />
                    <stop offset="0.515476" stopColor="#028DBD" />
                    <stop offset="0.892857" stopColor="#1B6C9B" />
                    <stop offset="1" stopColor="#226392" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            <SafeZoneWrapper showBleed={showBleed} showGuide={showGuide}>
              <div className="w-full flex flex-col justify-center h-full font-alexandria relative">
                <div className="flex gap-4 relative h-full z-10">
                  {/* Page 2 Left Column */}
                  <div className="w-1/2 flex flex-col gap-4">
                    {/* image8 */}
                    <div
                      data-image-slot="true"
                      className="w-full h-[500px] flex-1 place-self-center z-10 relative group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                      onMouseEnter={() => setHoveredSlot("image8")}
                      onMouseLeave={() => setHoveredSlot(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlot("image8");
                      }}
                    >
                      <BoxIndicator isVisible={isSlotActive("image8")} />
                      <div
                        className="w-full h-full relative overflow-hidden flex items-center justify-center"
                        onMouseMove={(e) => handleMouseMove("image8", e)}
                        onMouseUp={() => handleMouseUp("image8")}
                        onMouseLeave={() => handleMouseLeave("image8")}
                      >
                        {images.image8 ? (
                          <>
                            <div
                              className="w-full h-full cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => handleMouseDown("image8", e)}
                            >
                              <ImageEditor
                                src={images.image8}
                                scale={scale.image8}
                                position={position.image8}
                                rotation={rotation.image8}
                                objectFit="cover"
                                isProcessing={processingSlots.image8}
                              />
                            </div>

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
                              className="absolute top-24 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                              title="Rotate image"
                            >
                              <RotateCw className="w-4 h-4 text-gray-700" />
                            </button>

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => openImageSourceModal("image8")}
                              className="absolute top-24 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                              className="absolute top-24 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              title="Delete image"
                            >
                              <Trash className="w-4 h-4 text-red-500" />
                            </button>
                          </>
                        ) : (
                          <div
                            data-html2canvas-ignore="true"
                            onClick={() => openImageSourceModal("image8")}
                            className="w-full h-full bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer border border-dashed border-gray-400"
                          >
                            Select Image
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

                    <div
                      data-safezone-container="true"
                      className={`min-h-[170px] px-4 py-2 relative border-[3.5px] border-solid border-transparent rounded-lg transition-all duration-150 group/sec mt-2 ${
                        lockedSections.description
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)]"
                      }`}
                    >
                      {/* Lock / Unlock Toggle Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("description");
                        }}
                        className={`absolute top-2 right-2 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.description
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.description
                            ? "Unlock Description Section (enable dragging)"
                            : "Lock Description Section (disable dragging)"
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
                          onDelete={() =>
                            removeStandardField(
                              "propertyDescription",
                              "Property Description",
                              description ||
                                "Enter property description here...",
                              "Page 2 - Description",
                              fieldStyles.description,
                            )
                          }
                          deleteTitle="Remove Property Description"
                        >
                          <StyledInput
                            value={description}
                            rows={6}
                            onChange={(e) => setDescription(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("description", s)
                            }
                            inputStyle={fieldStyles.description}
                            className="font-normal text-[14px] min-h-[170px] h-auto z-20 text-black leading-[1.3] bg-transparent text-left focus:outline-none border-none placeholder-black placeholder:font-normal"
                            style={{
                              fontFamily: "Arial, sans-serif",
                              fontWeight: "normal",
                            }}
                            placeholder="On top of it all! Beautiful sub-penthouse in the well appointed CENTRO building. This centrally located 2 bedroom, 2 bathroom home boasts incredible, totally unobstructed VIEWS overlooking Brighouse Park & to the South and South Westproviding unhindered privacy. The perfect floorplan with open concept living and cross unit bedrooms. Dark laminate flooring, S/S appliances, Gas range and a large open 'den/nook' area perfect for the home office. Huge private balcony, great building amenities including exercise room, sauna, roof top courtyard and outdoor kids playground. With parking, and storage locker and balance of the the 5-10 warranty, this home provides nothing but exceptional value. Call today to set up your viewing. MLS # 0000"
                          />
                        </DraggableBox>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      {/* image9 */}
                      <div
                        data-image-slot="true"
                        className="h-[220px] relative z-10 group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                        onMouseEnter={() => setHoveredSlot("image9")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image9");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image9")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image9", e)}
                          onMouseUp={() => handleMouseUp("image9")}
                          onMouseLeave={() => handleMouseLeave("image9")}
                        >
                          {images.image9 ? (
                            <>
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image9", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image9}
                                  scale={scale.image9}
                                  position={position.image9}
                                  rotation={rotation.image9}
                                objectFit="cover"
                                isProcessing={processingSlots.image9}
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image9", "in")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image9", "out")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4 text-gray-700" />
                                </button>
                              </div>

                              {/* Rotate */}
                              <button
                                type="button"
                                onClick={() => handleRotate("image9")}
                                className="absolute top-2 right-[72px] z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => openImageSourceModal("image9")}
                                className="absolute top-2 right-10 z-10 bg-white p-1 rounded-full hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                                className="absolute top-2 right-2 z-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={() => openImageSourceModal("image9")}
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

                      {/* image10 */}
                      <div
                        data-image-slot="true"
                        className="h-[220px] relative z-10 group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                        onMouseEnter={() => setHoveredSlot("image10")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image10");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image10")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image10", e)}
                          onMouseUp={() => handleMouseUp("image10")}
                          onMouseLeave={() => handleMouseLeave("image10")}
                        >
                          {images.image10 ? (
                            <>
                              <div
                                className="w-full h-full cursor-grab active:cursor-grabbing"
                                onMouseDown={(e) =>
                                  handleMouseDown("image10", e)
                                }
                              >
                                <ImageEditor
                                  src={images.image10}
                                  scale={scale.image10}
                                  position={position.image10}
                                  rotation={rotation.image10}
                                objectFit="cover"
                                isProcessing={processingSlots.image10}
                                />
                              </div>

                              {/* Zoom Controls */}
                              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image10", "in")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4 text-gray-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleZoom("image10", "out")}
                                  className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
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
                                onClick={() => openImageSourceModal("image10")}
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
                              onClick={() => openImageSourceModal("image10")}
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
                    </div>

                    <div
                      data-safezone-container="true"
                      className={`w-full font-bold text-white text-[18px] mt-[10px] flex flex-wrap items-center gap-2 px-2 py-2 border-[3.5px] border-solid border-transparent rounded-lg transition-all duration-150 relative group/sec ${
                        lockedSections.specs
                          ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                          : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)]"
                      }`}
                    >
                      {/* Lock / Unlock Toggle Button */}
                      <button
                        type="button"
                        data-html2canvas-ignore="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSectionLock("specs");
                        }}
                        className={`absolute top-2 right-2 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                          lockedSections.specs
                            ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                            : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                        }`}
                        title={
                          lockedSections.specs
                            ? "Unlock Specs Section (enable dragging)"
                            : "Lock Specs Section (disable dragging)"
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

                      {!isFieldDeleted("specBedroom") && (
                        <DraggableBox
                          id="specBedroom"
                          position={fieldPositions.specBedroom}
                          onPositionChange={updateFieldPosition}
                          label="Bedroom"
                          zoom={0.55}
                          containerClassName="w-auto shrink-0"
                          className="flex items-center gap-1.5"
                          disabled={lockedSections.specs}
                          onDelete={() =>
                            removeStandardField(
                              "specBedroom",
                              "Bedrooms",
                              `${bedroom || "0"} BEDROOM •`,
                              "Page 3 - Property Specs",
                              fieldStyles.bedroom,
                            )
                          }
                          deleteTitle="Remove Bedrooms"
                        >
                          <StyledInput
                            value={bedroom}
                            onChange={(e) => setBedroom(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bedroom", s)
                            }
                            inputStyle={fieldStyles.bedroom}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto min-w-[1ch] h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="0"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={bedroomLabel}
                            onChange={(e) => setBedroomLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bedroomLabel", s)
                            }
                            inputStyle={fieldStyles.bedroomLabel}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium uppercase whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="BEDROOM"
                            wrapperClassName="w-auto shrink-0"
                          />
                        </DraggableBox>
                      )}

                      {!isFieldDeleted("specBedroom") && (
                        <span
                          className="font-medium text-[22px] text-white leading-[1.2] select-none pointer-events-none shrink-0"
                          style={{ fontFamily: "TrajanPro, serif", fontWeight: 500 }}
                        >
                          •
                        </span>
                      )}

                      {!isFieldDeleted("specBathroom") && (
                        <DraggableBox
                          id="specBathroom"
                          position={fieldPositions.specBathroom}
                          onPositionChange={updateFieldPosition}
                          label="Bathroom"
                          zoom={0.55}
                          containerClassName="w-auto shrink-0"
                          className="flex items-center gap-1.5"
                          disabled={lockedSections.specs}
                          onDelete={() =>
                            removeStandardField(
                              "specBathroom",
                              "Bathrooms",
                              `${bathroom || "0"} BATHROOM •`,
                              "Page 3 - Property Specs",
                              fieldStyles.bathroom,
                            )
                          }
                          deleteTitle="Remove Bathrooms"
                        >
                          <StyledInput
                            value={bathroom}
                            onChange={(e) => setBathroom(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bathroom", s)
                            }
                            inputStyle={fieldStyles.bathroom}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto min-w-[1ch] h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="0"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={bathroomLabel}
                            onChange={(e) => setBathroomLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("bathroomLabel", s)
                            }
                            inputStyle={fieldStyles.bathroomLabel}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium uppercase whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="BATHROOM"
                            wrapperClassName="w-auto shrink-0"
                          />
                        </DraggableBox>
                      )}

                      {!isFieldDeleted("specBathroom") && (
                        <span
                          className="font-medium text-[22px] text-white leading-[1.2] select-none pointer-events-none shrink-0"
                          style={{ fontFamily: "TrajanPro, serif", fontWeight: 500 }}
                        >
                          •
                        </span>
                      )}

                      {!isFieldDeleted("specSqft") && (
                        <DraggableBox
                          id="specSqft"
                          position={fieldPositions.specSqft}
                          onPositionChange={updateFieldPosition}
                          label="Sq Ft"
                          zoom={0.55}
                          containerClassName="w-auto shrink-0"
                          className="flex items-center gap-1.5"
                          disabled={lockedSections.specs}
                          onDelete={() =>
                            removeStandardField(
                              "specSqft",
                              "Square Footage",
                              `${sqft || "000"} SQ FT •`,
                              "Page 3 - Property Specs",
                              fieldStyles.sqft,
                            )
                          }
                          deleteTitle="Remove Square Footage"
                        >
                          <StyledInput
                            value={sqft}
                            onChange={(e) => setSqft(e.target.value)}
                            onChangeStyle={(s) => updateFieldStyle("sqft", s)}
                            inputStyle={fieldStyles.sqft}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto min-w-[2ch] h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="000"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={sqftLabel}
                            onChange={(e) => setSqftLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("sqftLabel", s)
                            }
                            inputStyle={fieldStyles.sqftLabel}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium uppercase whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="SQ FT"
                            wrapperClassName="w-auto shrink-0"
                          />
                        </DraggableBox>
                      )}

                      {!isFieldDeleted("specSqft") && (
                        <span
                          className="font-medium text-[22px] text-white leading-[1.2] select-none pointer-events-none shrink-0"
                          style={{ fontFamily: "TrajanPro, serif", fontWeight: 500 }}
                        >
                          •
                        </span>
                      )}

                      {!isFieldDeleted("specBuiltYear") && (
                        <DraggableBox
                          id="specBuiltYear"
                          position={fieldPositions.specBuiltYear}
                          onPositionChange={updateFieldPosition}
                          label="Built"
                          zoom={0.55}
                          containerClassName="w-auto shrink-0"
                          className="flex items-center gap-1.5"
                          disabled={lockedSections.specs}
                          onDelete={() =>
                            removeStandardField(
                              "specBuiltYear",
                              "Year Built",
                              `BUILT IN ${builtYear || "0000"}`,
                              "Page 3 - Property Specs",
                              fieldStyles.builtYear,
                            )
                          }
                          deleteTitle="Remove Year Built"
                        >
                          <StyledInput
                            value={builtYearLabel}
                            onChange={(e) => setBuiltYearLabel(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("builtYearLabel", s)
                            }
                            inputStyle={fieldStyles.builtYearLabel}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium uppercase whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="BUILT IN"
                            wrapperClassName="w-auto shrink-0"
                          />
                          <StyledInput
                            value={builtYear}
                            onChange={(e) => setBuiltYear(e.target.value)}
                            onChangeStyle={(s) =>
                              updateFieldStyle("builtYear", s)
                            }
                            inputStyle={fieldStyles.builtYear}
                            className="font-medium text-[22px] text-white bg-transparent text-left w-auto min-w-[2ch] h-auto leading-[1.2] focus:outline-none border-none placeholder-gray-300 placeholder:font-medium whitespace-nowrap"
                            style={{
                              fontFamily: "TrajanPro, serif",
                              fontWeight: 500,
                            }}
                            placeholder="0000"
                            wrapperClassName="w-auto shrink-0"
                          />
                        </DraggableBox>
                      )}
                    </div>
                  </div>

                  {/* Page 2 Right Column */}
                  <div className="w-1/2 flex gap-4 h-full">
                    <div className="w-[50%] h-full">
                      <div className="flex flex-col gap-4 h-full w-full pb-3">
                        {/* image11 */}
                        <div
                          data-image-slot="true"
                          className="flex-1 min-h-0 w-full relative z-10 group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                          onMouseEnter={() => setHoveredSlot("image11")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSlot("image11");
                          }}
                        >
                          <BoxIndicator isVisible={isSlotActive("image11")} />
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image11", e)}
                            onMouseUp={() => handleMouseUp("image11")}
                            onMouseLeave={() => handleMouseLeave("image11")}
                          >
                            {images.image11 ? (
                              <>
                                <div
                                  className="w-full h-full cursor-grab active:cursor-grabbing"
                                  onMouseDown={(e) =>
                                    handleMouseDown("image11", e)
                                  }
                                >
                                  <ImageEditor
                                    src={images.image11}
                                    scale={scale.image11}
                                    position={position.image11}
                                    rotation={rotation.image11}
                                objectFit="cover"
                                isProcessing={processingSlots.image11}
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image11", "in")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image11", "out")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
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
                                  onClick={() =>
                                    openImageSourceModal("image11")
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
                                onClick={() => openImageSourceModal("image11")}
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

                        {/* image12 */}
                        <div
                          data-image-slot="true"
                          className="flex-1 min-h-0 w-full relative z-10 group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                          onMouseEnter={() => setHoveredSlot("image12")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSlot("image12");
                          }}
                        >
                          <BoxIndicator isVisible={isSlotActive("image12")} />
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image12", e)}
                            onMouseUp={() => handleMouseUp("image12")}
                            onMouseLeave={() => handleMouseLeave("image12")}
                          >
                            {images.image12 ? (
                              <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image12}
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image12", "in")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image12", "out")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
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
                                  onClick={() =>
                                    openImageSourceModal("image12")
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
                                onClick={() => openImageSourceModal("image12")}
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

                        {/* image13 */}
                        <div
                          data-image-slot="true"
                          className="flex-1 min-h-0 w-full relative z-10 group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                          onMouseEnter={() => setHoveredSlot("image13")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSlot("image13");
                          }}
                        >
                          <BoxIndicator isVisible={isSlotActive("image13")} />
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image13", e)}
                            onMouseUp={() => handleMouseUp("image13")}
                            onMouseLeave={() => handleMouseLeave("image13")}
                          >
                            {images.image13 ? (
                              <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image13}
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image13", "in")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image13", "out")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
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
                                  onClick={() =>
                                    openImageSourceModal("image13")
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
                                onClick={() => openImageSourceModal("image13")}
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

                        {/* image14 */}
                        <div
                          data-image-slot="true"
                          className="flex-1 min-h-0 w-full relative z-10 group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                          onMouseEnter={() => setHoveredSlot("image14")}
                          onMouseLeave={() => setHoveredSlot(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSlot("image14");
                          }}
                        >
                          <BoxIndicator isVisible={isSlotActive("image14")} />
                          <div
                            className="w-full h-full relative overflow-hidden flex items-center justify-center"
                            onMouseMove={(e) => handleMouseMove("image14", e)}
                            onMouseUp={() => handleMouseUp("image14")}
                            onMouseLeave={() => handleMouseLeave("image14")}
                          >
                            {images.image14 ? (
                              <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image14}
                                  />
                                </div>

                                {/* Zoom Controls */}
                                <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image14", "in")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
                                    title="Zoom In"
                                  >
                                    <ZoomIn className="w-4 h-4 text-gray-700" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleZoom("image14", "out")}
                                    className="bg-white p-1 rounded-full shadow hover:bg-gray-100"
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
                                  onClick={() =>
                                    openImageSourceModal("image14")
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
                                onClick={() => openImageSourceModal("image14")}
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
                      </div>
                    </div>

                    <div className="w-[50%] flex flex-col justify-between gap-[100px]">
                      {/* image15 */}
                      <div
                        data-image-slot="true"
                        className="w-full h-[590px] mb-4 place-self-center z-10 relative group cursor-pointer border-[3px] border-white shadow-[4px_4px_6px_rgba(0,0,0,0.85)]"
                        onMouseEnter={() => setHoveredSlot("image15")}
                        onMouseLeave={() => setHoveredSlot(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot("image15");
                        }}
                      >
                        <BoxIndicator isVisible={isSlotActive("image15")} />
                        <div
                          className="w-full h-full relative overflow-hidden flex items-center justify-center"
                          onMouseMove={(e) => handleMouseMove("image15", e)}
                          onMouseUp={() => handleMouseUp("image15")}
                          onMouseLeave={() => handleMouseLeave("image15")}
                        >
                          {images.image15 ? (
                            <>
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
                                objectFit="cover"
                                isProcessing={processingSlots.image15}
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
                                className="absolute top-2 right-[72px] bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto print:hidden"
                                title="Rotate image"
                              >
                                <RotateCw className="w-4 h-4 text-gray-700" />
                              </button>

                              {/* Edit Button */}
                              <button
                                type="button"
                                onClick={() => openImageSourceModal("image15")}
                                className="absolute top-2 right-10 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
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
                                className="absolute top-2 right-2 bg-white p-1 rounded-full shadow hover:bg-gray-100 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                                title="Delete image"
                              >
                                <Trash className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          ) : (
                            <div
                              data-html2canvas-ignore="true"
                              onClick={() => openImageSourceModal("image15")}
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

                      {/* Detail fields â€” titles & values are both editable and removable with freeform Canva-style movement */}
                      <div
                        data-safezone-container="true"
                        className={`relative z-10 flex gap-4 pb-[5px] text-white text-[12px] leading-relaxed pt-[16px] min-h-[240px] border-[3.5px] border-solid border-transparent rounded-lg p-2.5 transition-all duration-150 group/sec ${
                          lockedSections.details
                            ? "hover:border-amber-400 hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-500/5"
                            : "hover:border-[#8B3DFF] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_0_12px_rgba(139,61,255,0.4)]"
                        }`}
                      >
                        {/* Lock / Unlock Toggle Button */}
                        <button
                          type="button"
                          data-html2canvas-ignore="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSectionLock("details");
                          }}
                          className={`absolute top-2 right-2 z-30 p-1 rounded-md transition-all duration-150 shadow-sm flex items-center gap-1 text-[8px] font-medium cursor-pointer opacity-0 group-hover/sec:opacity-100 ${
                            lockedSections.details
                              ? "bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600"
                              : "bg-white/90 text-gray-700 hover:bg-white border border-gray-200"
                          }`}
                          title={
                            lockedSections.details
                              ? "Unlock Detail Fields (enable dragging)"
                              : "Lock Detail Fields (disable dragging)"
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

                        {/* Left column fields */}
                        <div className="space-y-2 text-[8px] w-1/2">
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
                              onDelete={() => removeDetailField(field.id)}
                              deleteTitle="Remove field"
                            >
                              <DetailFieldRow
                                field={field}
                                onTitleChange={(t) =>
                                  updateDetailTitle(field.id, t)
                                }
                                onTitleStyleChange={(s) =>
                                  updateDetailTitleStyle(field.id, s)
                                }
                                onValueChange={(v) =>
                                  updateDetailValue(field.id, v)
                                }
                                onStyleChange={(s) =>
                                  updateDetailStyle(field.id, s)
                                }
                              />
                            </DraggableBox>
                          ))}
                        </div>

                        {/* Right column fields */}
                        <div className="space-y-2 text-[8px] w-1/2 pt-[22px]">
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
                              onDelete={() => removeDetailField(field.id)}
                              deleteTitle="Remove field"
                            >
                              <DetailFieldRow
                                field={field}
                                onTitleChange={(t) =>
                                  updateDetailTitle(field.id, t)
                                }
                                onTitleStyleChange={(s) =>
                                  updateDetailTitleStyle(field.id, s)
                                }
                                onValueChange={(v) =>
                                  updateDetailValue(field.id, v)
                                }
                                onStyleChange={(s) =>
                                  updateDetailStyle(field.id, s)
                                }
                              />
                            </DraggableBox>
                          ))}
                        </div>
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

BcfpStandard6.displayName = "BcfpStandard6";
export default BcfpStandard6;
