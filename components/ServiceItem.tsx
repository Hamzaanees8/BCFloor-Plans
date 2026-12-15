import React, { useState } from "react";
import { ChevronDownIcon, DropDownArrow } from "./Icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./ui/accordion";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { DeleteVendorService } from "@/app/dashboard/vendors/vendors";
import { Button } from "./ui/button";
import { useAppContext } from "@/app/context/AppContext";
import { CurrentUser, SelectedService, Services } from "./WorkHours";
import { toast } from "sonner";

const timeNeededOptions = [
  { label: "No adjustment", value: 0 },
  { label: "Reduce appointment time by 15 mins", value: -15 },
  { label: "Increase appointment time by 15 mins", value: 15 },
  { label: "Reduce appointment time by 30 mins", value: -30 },
  { label: "Increase appointment time by 30 mins", value: 30 },
  { label: "Reduce appointment time by 45 mins", value: -45 },
  { label: "Increase appointment time by 45 mins", value: 45 },
  { label: "Reduce appointment time by 60 mins", value: -60 },
  { label: "Increase appointment time by 60 mins", value: 60 },
  { label: "Reduce appointment time by 75 mins", value: -75 },
  { label: "Increase appointment time by 75 mins", value: 75 },
  { label: "Reduce appointment time by 90 mins", value: -90 },
  { label: "Increase appointment time by 90 mins", value: 90 },
  { label: "Reduce appointment time by 105 mins", value: -105 },
  { label: "Increase appointment time by 105 mins", value: 105 },
  { label: "Reduce appointment time by 120 mins", value: -120 },
  { label: "Increase appointment time by 120 mins", value: 120 },
];

interface ServiceItemProps {
  selectedService: SelectedService;
  servicesData: Services[];
  index: number;
  onChange: (
    index: number,
    optionUuid: string,
    field: "vendor_price" | "adjustment_time" | "pay_type" | "sq_ft_rate" | "min_price",
    value: number | string,
  ) => void;
  onRemove: (index: number) => void;
  currentUser: CurrentUser | null;
  fieldErrors?: Record<string, string[]>;
}

const ServiceItem = ({
  selectedService,
  servicesData,
  index,
  onChange,
  onRemove,
  currentUser,
  fieldErrors,
}: ServiceItemProps) => {
  const [showTimeFields, setShowTimeFields] = useState(false);
  const { userType } = useAppContext();

  // Find the full service data with multiple fallbacks
  const serviceData =
    servicesData.find(
      (s) => s.uuid === selectedService.service_id || String((s as any).id) === String(selectedService.service_id)
    ) ||
    selectedService.service ||
    (currentUser?.vendor_services?.find(
      (vs) =>
        vs.uuid === selectedService.vendor_service_id ||
        String(vs.service_id) === String(selectedService.service_id) ||
        vs.service?.uuid === selectedService.service_id
    )?.service as any);

  const serviceName = serviceData?.name || (selectedService.service as any)?.name || "Unknown Service";

  // Get product options from service data
  const productOptions =
    serviceData?.product_options ||
    (serviceData as any)?.productOptions ||
    [];

  const handleOptionChange = (
    optionUuid: string,
    field: "vendor_price" | "adjustment_time" | "pay_type" | "sq_ft_rate" | "min_price",
    value: string | number,
  ) => {
    onChange(index, optionUuid, field, value);
  };

  // Find option data from selectedService
  const getOptionData = (optionUuid: string) => {
    return selectedService.options.find(
      (opt) => opt.option_uuid === optionUuid,
    );
  };

  async function handleRemove(vendor_service_id?: string) {
    try {
      if (vendor_service_id) {
        await DeleteVendorService(currentUser?.uuid ?? "", vendor_service_id);
        toast.success("Service removed from database");
      }
      onRemove(index);
    } catch (error) {
      console.log(error);
      toast.error("Failed to remove service");
    }
  }

  const isVendor = userType === "vendor";

  return (
    <div className="p-4 w-full md:w-[480px] text-[#666] font-alexandria">
      <label htmlFor="serviceName" className="block text-sm font-normal mb-2">
        Service Name <span className="text-red-500">*</span>
      </label>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center justify-between gap-3 w-full">
          <span
            className={`flex-1 border rounded-[8px] h-[42px] flex items-center pl-2 text-sm font-medium ${
              fieldErrors?.[`services[${index}].service_id`]
                ? "border-red-500"
                : "border-[#BBBBBB]"
            }`}
            style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
          >
            {serviceName}
          </span>
          <button
            type="button"
            onClick={() => setShowTimeFields(!showTimeFields)}
            className="p-1 hover:bg-gray-100 rounded flex items-center justify-center border border-gray-300 hover:border-gray-400 transition h-[42px] w-[42px]"
          >
            {showTimeFields ? <ChevronDownIcon /> : <DropDownArrow />}
          </button>
        </div>
      </div>
      {fieldErrors?.[`services[${index}].service_id`] && (
        <p className="text-red-500 text-xs mt-1 mb-2">
          {fieldErrors[`services[${index}].service_id`][0]}
        </p>
      )}

      {showTimeFields && productOptions.length > 0 && (
        <div className="space-y-3">
          <Accordion type="single" collapsible className="space-y-3">
            {productOptions.map((option: any, optIndex: number) => {
              const optionUuid = option.uuid ? String(option.uuid) : "";
              const accordionValue =
                optionUuid ||
                (option.id !== undefined && option.id !== null
                  ? `option-${option.id}`
                  : `option-idx-${optIndex}`);
              const optionData = getOptionData(optionUuid);
              const priceErrorKey = `services[${index}].options[${optionUuid}].vendor_price`;
              const hasError = fieldErrors?.[priceErrorKey];
              const defaultOptionPayType = (option as any)?.vendor_pay_type || (serviceData as any)?.vendor_pay_type || "flat";
              const payType = optionData?.pay_type || defaultOptionPayType;
              const defaultPrice = (option as any)?.vendor_price ?? (serviceData as any)?.vendor_price ?? 0;
              const defaultSqFtRate = (option as any)?.vendor_sq_ft_rate ?? (serviceData as any)?.vendor_sq_ft_rate ?? 0;
              const defaultMinPrice = (option as any)?.vendor_min_price ?? (serviceData as any)?.vendor_min_price ?? 0;

              return (
                <AccordionItem key={accordionValue} value={accordionValue} className="border border-gray-200 rounded-lg overflow-hidden">
                  <AccordionTrigger className="flex justify-between items-center px-4 py-2.5 bg-gray-50/70 hover:bg-gray-100/70 text-sm">
                    <span className="font-semibold text-gray-800">{option.title}</span>
                  </AccordionTrigger>
                  <AccordionContent className="p-4 text-[#666] space-y-3.5 bg-white">
                    {/* Pay Type Selector */}
                    <div>
                      <Label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Payout Calculation Type
                      </Label>
                      <Select
                        value={payType}
                        onValueChange={(val) =>
                          handleOptionChange(optionUuid, "pay_type", val)
                        }
                        disabled={isVendor}
                      >
                        <SelectTrigger
                          className="h-[38px] w-full border text-xs border-gray-300"
                          style={{
                            backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                          }}
                        >
                          <SelectValue placeholder="Select Payout Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="flat">Flat Rate ($)</SelectItem>
                          <SelectItem value="per_sq_ft">Per Sq. Ft. ($/sq.ft)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Rate inputs based on Pay Type */}
                    {payType === "per_sq_ft" ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <Label
                            htmlFor={`sqft-rate-${accordionValue}`}
                            className="block text-xs font-semibold text-gray-700 mb-1"
                          >
                            Sq. Ft. Rate ($/sq.ft) <span className="text-red-500">*</span>
                          </Label>
                          <Input
                            id={`sqft-rate-${accordionValue}`}
                            type="number"
                            step="0.001"
                            placeholder={defaultSqFtRate > 0 ? `e.g. ${defaultSqFtRate} (Default)` : "e.g. 0.035"}
                            value={optionData?.sq_ft_rate ?? ""}
                            onChange={(e) =>
                              handleOptionChange(
                                optionUuid,
                                "sq_ft_rate",
                                e.target.value === "" ? "" : Number(e.target.value),
                              )
                            }
                            className="h-[38px] w-full border text-xs border-gray-300"
                            style={{
                              backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                            }}
                            disabled={isVendor}
                          />
                        </div>
                        <div>
                          <Label
                            htmlFor={`min-price-${accordionValue}`}
                            className="block text-xs font-semibold text-gray-700 mb-1"
                          >
                            Guaranteed Minimum ($)
                          </Label>
                          <Input
                            id={`min-price-${accordionValue}`}
                            type="number"
                            step="0.01"
                            placeholder={defaultMinPrice > 0 ? `e.g. ${Number(defaultMinPrice).toFixed(2)} (Default)` : "e.g. 75.00"}
                            value={optionData?.min_price ?? ""}
                            onChange={(e) =>
                              handleOptionChange(
                                optionUuid,
                                "min_price",
                                e.target.value === "" ? "" : Number(e.target.value),
                              )
                            }
                            className="h-[38px] w-full border text-xs border-gray-300"
                            style={{
                              backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                            }}
                            disabled={isVendor}
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <Label
                          htmlFor={`price-${accordionValue}`}
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Flat Payout Amount ($) <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id={`price-${accordionValue}`}
                          type="number"
                          step="0.01"
                          placeholder={defaultPrice > 0 ? `e.g. ${Number(defaultPrice).toFixed(2)} (Default)` : "e.g. 120.00"}
                          value={
                            optionData?.vendor_price !== undefined && optionData?.vendor_price !== null
                              ? optionData.vendor_price
                              : ""
                          }
                          onChange={(e) =>
                            handleOptionChange(
                              optionUuid,
                              "vendor_price",
                              e.target.value === "" ? "" : Number(e.target.value),
                            )
                          }
                          className={`h-[38px] w-full border text-xs ${
                            hasError ? "border-red-500" : "border-gray-300"
                          }`}
                          style={{
                            backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                          }}
                          disabled={isVendor}
                        />
                        {hasError && (
                          <p className="text-red-500 text-xs mt-1">
                            {fieldErrors[priceErrorKey][0]}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Time Adjustment */}
                    <div>
                      <Label
                        htmlFor={`time-${accordionValue}`}
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Time Adjustment <span className="text-red-500">*</span>
                      </Label>
                      {(() => {
                        const rawVal = optionData?.adjustment_time;
                        let stringVal = "0";
                        if (
                          rawVal !== undefined &&
                          rawVal !== null &&
                          rawVal !== "no adjustment" &&
                          rawVal !== ""
                        ) {
                          stringVal = String(rawVal);
                        }
                        return (
                          <Select
                            value={stringVal}
                            onValueChange={(value) =>
                              handleOptionChange(
                                optionUuid,
                                "adjustment_time",
                                Number(value)
                              )
                            }
                            disabled={isVendor}
                          >
                            <SelectTrigger
                              className="h-[38px] w-full border text-xs border-gray-300"
                              style={{
                                backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                              }}
                            >
                              <SelectValue placeholder="Select Time Adjustment" />
                            </SelectTrigger>
                            <SelectContent>
                              {timeNeededOptions.map((opt) => (
                                <SelectItem key={opt.value} value={String(opt.value)}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        );
                      })()}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>
      )}
      {!isVendor && (
        <div className="flex justify-end mr-0 md:mr-9 mt-4">
          <Button
            className={`w-[110px] h-[35px] border-[1px] ${userType}-border ${userType}-bg text-[14px] font-[400] text-[#EEEEEE] flex gap-[5px] items-center hover:text-[#fff] hover-${userType}-bg`}
            onClick={() =>
              handleRemove(selectedService?.vendor_service_id ?? "")
            }
          >
            Remove
          </Button>
        </div>
      )}
      {showTimeFields && productOptions.length === 0 && (
        <div className="border border-gray-200 rounded-lg p-4 space-y-3.5 bg-white">
          <p className="text-xs text-gray-500 italic">
            This service has no product options. Payout rates apply directly to the service.
          </p>
          <div>
            <Label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Payout Calculation Type
            </Label>
            <Select
              value={selectedService.pay_type || (serviceData as any)?.vendor_pay_type || "flat"}
              onValueChange={(val) =>
                onChange(index, "", "pay_type", val)
              }
              disabled={isVendor}
            >
              <SelectTrigger
                className="h-[38px] w-full border text-xs border-gray-300"
                style={{
                  backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                }}
              >
                <SelectValue placeholder="Select Payout Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="flat">Flat Rate ($)</SelectItem>
                <SelectItem value="per_sq_ft">Per Sq. Ft. ($/sq.ft)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(selectedService.pay_type || (serviceData as any)?.vendor_pay_type) === "per_sq_ft" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="block text-xs font-semibold text-gray-700 mb-1">
                  Sq. Ft. Rate ($/sq.ft) <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="number"
                  step="0.001"
                  placeholder="e.g. 0.035"
                  value={selectedService.sq_ft_rate ?? ""}
                  onChange={(e) =>
                    onChange(
                      index,
                      "",
                      "sq_ft_rate",
                      e.target.value === "" ? "" : Number(e.target.value)
                    )
                  }
                  className="h-[38px] w-full border text-xs border-gray-300"
                  style={{
                    backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                  }}
                  disabled={isVendor}
                />
              </div>
              <div>
                <Label className="block text-xs font-semibold text-gray-700 mb-1">
                  Guaranteed Minimum ($)
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="e.g. 75.00"
                  value={selectedService.min_price ?? ""}
                  onChange={(e) =>
                    onChange(
                      index,
                      "",
                      "min_price",
                      e.target.value === "" ? "" : Number(e.target.value)
                    )
                  }
                  className="h-[38px] w-full border text-xs border-gray-300"
                  style={{
                    backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                  }}
                  disabled={isVendor}
                />
              </div>
            </div>
          ) : (
            <div>
              <Label className="block text-xs font-semibold text-gray-700 mb-1">
                Flat Payout Amount ($) <span className="text-red-500">*</span>
              </Label>
              <Input
                type="number"
                step="0.01"
                placeholder="e.g. 120.00"
                value={
                  selectedService.vendor_price !== undefined &&
                  selectedService.vendor_price !== null
                    ? selectedService.vendor_price
                    : ""
                }
                onChange={(e) =>
                  onChange(
                    index,
                    "",
                    "vendor_price",
                    e.target.value === "" ? "" : Number(e.target.value)
                  )
                }
                className="h-[38px] w-full border text-xs border-gray-300"
                style={{
                  backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
                }}
                disabled={isVendor}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ServiceItem;
