import React, { useEffect, useState } from "react";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import TextInput, { RadioInput } from "../common/Inputs";
import CustomSelect from "../common/CustomSelect";
import "../../assets/styles/components/InsertScoutPage.scss";
import PageTitle from "../common/PageTitle";
import {
  useGetScoutsInSectorQuery,
  useUpdateScoutMutation,
} from "../../redux/slices/scoutApiSlice";
import Button from "../common/Button";
import { toast } from "react-toastify";
import { useGetSectorsQuery } from "../../redux/slices/sectorApiSlice";
import RadioButtonGroup from "../atoms/inputs/RadioButtonGroup";


// Sector names can contain spaces (e.g. "اعداد قادة", "غزلان بنات"), so the
// select value keeps baseName and suffixName apart with a separator.
const SECTOR_SEP = "|||";
const sectorKey = (base: string, suffix: string) => `${base}${SECTOR_SEP}${suffix ?? ""}`;
const splitSectorKey = (key: string): [string, string] => {
  const [base = "", suffix = ""] = (key || "").split(SECTOR_SEP);
  return [base, suffix];
};

const UpdateScoutPage = () => {
  const userInfo: any = useAuthUser();
  const isRegularCaptain = userInfo?.type === "regular";
  const [name, setName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [currentChosenSector, setCurrentChosenSector] = useState("");
  const [newSector, setNewSector] = useState("");
  const [chosenScout, setChosenScout] = useState("");
  const [scoutSearch, setScoutSearch] = useState("");
  const [enrollDate, setEnrollDate] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [photo, setPhoto] = useState("");
  const [birthCertificate, setBirthCertificate] = useState("");

  const [updateScout, { isLoading: isLoadingUpdateScout }] =
    useUpdateScoutMutation();

  const setScoutData = (scoutId) => {
    const chosenScout = scouts.filter((scout) => scout?.scoutId == scoutId);

    if (!chosenScout) return;
    console.log("chosen scout = " +  JSON.stringify(chosenScout[0], null, 2))
    setName(chosenScout[0].name);
    setGender(chosenScout[0].gender === "male" ? "ذكر" : "أنثى");
    setAddress(chosenScout[0].address);
    const birthDate = chosenScout[0].birthDate ? chosenScout[0].birthDate.split('T')[0] : "";
    setBirthDate(birthDate);
    setPhoneNumber(chosenScout[0].phoneNumber);
    setBirthCertificate(chosenScout[0].birthCertificate);
    setPhoto(chosenScout[0].photo);
    setNewSector(sectorKey(chosenScout[0].sectorBaseName, chosenScout[0].sectorSuffixName));
    const enrollDate = chosenScout[0].enrollDate ? chosenScout[0].enrollDate.split('T')[0] : "";
    setEnrollDate(enrollDate);
  };

  let sectors = [];
  let scouts = [];

  //getting allSectors in the system
  const {
    data: sectorData,
    isFetching: isFetchingSector,
    isSuccess: isSuccessSector,
  } = useGetSectorsQuery({});

  //getting scouts in the chosen sector
  useEffect(() => {
    if (isRegularCaptain && userInfo?.rSectorBaseName && !currentChosenSector) {
      setCurrentChosenSector(sectorKey(userInfo.rSectorBaseName, userInfo.rSectorSuffixName ?? ""));
    }
  }, [isRegularCaptain, userInfo?.rSectorBaseName, userInfo?.rSectorSuffixName]);

  const [queryBase, querySuffix] = splitSectorKey(currentChosenSector);
  let sectorToQuery = {
    sectorBaseName: queryBase,
    sectorSuffixName: querySuffix,
  };

  const {
    data: scoutsData,
    isFetching: isFetchingScouts,
    isSuccess: isSuccessScouts,
  } = useGetScoutsInSectorQuery(sectorToQuery);

  if (sectorData && !isFetchingSector) {
    sectors = isRegularCaptain && userInfo?.rSectorBaseName
      ? [{ baseName: userInfo.rSectorBaseName, suffixName: userInfo.rSectorSuffixName ?? "" }]
      : sectorData.body;
    if (sectors.length === 0) {
      sectors = [{ baseName: "لا يوجد قطاع", suffixName: "" }];
    }
  }

  let missingBirthDates = 0;
  if (!isFetchingScouts && scoutsData) {
    scouts = scoutsData?.body;
    missingBirthDates = scouts.filter((s) => !s.birthDate).length;
    if (scouts.length === 0) {
      scouts = [
        {
          name: "لا يوجد كشافين في هذا القطاع",
          scoutId: null,
        },
      ];
    }
  }

  // Missing birth dates first, then filtered by the search box
  const normalize = (t: string) =>
    String(t || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").trim();
  const visibleScouts = [...scouts]
    .sort((a, b) => Number(!!a.birthDate) - Number(!!b.birthDate))
    .filter((s) => !scoutSearch.trim() || normalize(s.name).includes(normalize(scoutSearch)));

  if (isSuccessSector) {
    console.log("sectorData = ", sectorData);
  }

  if (isSuccessScouts) {
    console.log("scoutsData = ", scoutsData);
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!chosenScout) {
      toast.error("اختار الكشاف الأول");
      return;
    }
    const newScout = {
      scoutId: Number(chosenScout),
      name: name,
      gender: gender === "ذكر" ? "male" : "female",
      sectorBaseName: splitSectorKey(newSector)[0],
      sectorSuffixName: splitSectorKey(newSector)[1],
      phoneNumber: phoneNumber,
      address: address,
      photo: null,
      birthCertificate: null,
      birthDate: birthDate,
      enrollDate: enrollDate,
    };

    try {
      const res = await updateScout(newScout).unwrap();
      if (res.status === 400 || res.status === 500)
        throw new Error("Something went wrong while updating the scout");
      toast.success("تم تعديل الكشاف بنجاح");
    } catch (err) {
      toast.error("حدث خطأ أثناء تعديل الكشاف");
      toast.error(err?.data?.arabicMessage);
      console.log(err?.data?.message);
    }
  };

  return (
    <div className="add-scout-page container">
      <PageTitle title="تعديل كشافيين" />
      <section className="add-new-scout">
        <form className="add-scout-form" onSubmit={handleSubmit}>
          <h4>اختار الكشاف</h4>
          <div>
            <div className="horizontally-aligned">
              <CustomSelect
                name="currentSectors"
                label={"اختر القطاع"}
                data={sectors.map((sector) => {
                  return {
                    ...sector,
                    sectorAllName: sector.baseName + " " + sector.suffixName,
                    sectorKey: sectorKey(sector.baseName, sector.suffixName),
                  };
                })}
                displayMember={"sectorAllName"}
                valueMember={"sectorKey"}
                selectedValue={currentChosenSector}
                required={true}
                onChange={(e) => {
                  setCurrentChosenSector(e.target.value);
                  setChosenScout("");
                  setScoutSearch("");
                }}
              />
            </div>
            {missingBirthDates > 0 && (
              <p style={{ color: "#f59e0b", margin: "0.5rem 0" }}>
                ⚠️ {missingBirthDates} كشاف في القطاع ده ناقصهم تاريخ الميلاد (مكتوب جنبهم في القايمة). اختار كل واحد وكمّل التاريخ واحفظ.
              </p>
            )}
            {/* In-page searchable list instead of a native <select>: with ~50 names,
                Chrome on Linux opens the native list on top of the box and it closes
                as soon as the mouse is released. */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1rem" }}>
              <span>اختر الكشاف</span>
              <input
                type="text"
                value={scoutSearch}
                onChange={(e) => setScoutSearch(e.target.value)}
                placeholder="اكتب جزء من الاسم للبحث..."
                style={{ padding: "0.6rem 0.8rem", borderRadius: "8px", border: "1px solid #4b5563", background: "#1f2937", color: "inherit", direction: "rtl" }}
              />
              <div
                role="listbox"
                style={{ maxHeight: "260px", overflowY: "auto", border: "1px solid #4b5563", borderRadius: "8px", background: "#111827" }}
              >
                {visibleScouts.length === 0 && (
                  <div style={{ padding: "0.6rem 0.8rem", opacity: 0.7 }}>
                    {scouts.length ? "مفيش كشاف بالاسم ده" : "اختار القطاع الأول"}
                  </div>
                )}
                {visibleScouts.map((scout) => {
                  const selected = String(scout.scoutId) === String(chosenScout);
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      key={scout.scoutId ?? "none"}
                      disabled={!scout.scoutId}
                      onClick={() => {
                        setChosenScout(String(scout.scoutId));
                        setScoutData(scout.scoutId);
                      }}
                      style={{
                        display: "flex", justifyContent: "space-between", gap: "0.5rem", width: "100%",
                        padding: "0.55rem 0.8rem", border: "none", borderBottom: "1px solid #1f2937",
                        background: selected ? "#6d28d9" : "transparent", color: "inherit",
                        textAlign: "right", cursor: scout.scoutId ? "pointer" : "default", fontSize: "0.95rem",
                      }}
                    >
                      <span>{scout.name}</span>
                      {scout.scoutId && !scout.birthDate && (
                        <span style={{ color: selected ? "#fde68a" : "#f59e0b", whiteSpace: "nowrap" }}>⚠️ ناقص تاريخ الميلاد</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <h4>تعديل الكشاف</h4>
          <div>
            <div className="horizontally-aligned">
                <TextInput
                  type="text"
                  label="الاسم"
                  name="name"
                  placeholder="جون دوي السيد"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    e.target.setCustomValidity("");
                  }}
                  pattern="^[\u0600-\u06FFa-zA-Z\s]+$"
                  onInvalid={(e: FormEvent) => {
                    const inputEl = e.target as HTMLInputElement;
                    inputEl.setCustomValidity(
                      "الاسم يكون حروف عربية أو إنجليزية فقط"
                    );
                  }}
                  required={true}
                />
            </div>
            <div className="horizontally-aligned">
              <div className="form-card">
                <CustomSelect
                  name="sectors"
                  label={"اختر القطاع"}
                  data={sectors.map((sector) => {
                    return {
                      ...sector,
                      sectorAllName: sector.baseName + " " + sector.suffixName,
                      sectorKey: sectorKey(sector.baseName, sector.suffixName),
                    };
                  })}
                  displayMember={"sectorAllName"}
                  valueMember={"sectorKey"}
                  selectedValue={newSector}
                  required={true}
                  onChange={(e) => setNewSector(e.target.value)}
                  />
              </div>
              <div className="form-card">
                <RadioInput
                  label="النوع"
                  name="gender"
                  valuesArr={["ذكر", "أنثى"]}
                  checkedValue={gender}
                  onChange={(e) => setGender(e.target.value)}
                  required={true}
                />
              </div>
            </div>
          </div>
          <div>
            <small>*المعلومات التالية غير ضرورية ويمكن تعديلها لاحقاً</small>
            <div className="horizontally-aligned">
              <TextInput
                type="text"
                label="عنوان الإقامة"
                name="address"
                placeholder="١٢٣ شارع الرئيسي، الحي السابع، مدينة المستقبل، القاهرة، مصر"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  e.target.setCustomValidity("");
                }}
                onInvalid={(e) => {
                  const inputEl = e.target as HTMLInputElement;
                  inputEl.setCustomValidity(
                    "الرجاء إدخال العنوان فقط (باللغة العربية أو الإنجليزية)"
                  );
                }}
              />
            </div>
            <div className="horizontally-aligned">
              <TextInput
                type="tel"
                label="رقم الهاتف"
                name="phoneNumber"
                placeholder="01234567890"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                  e.target.setCustomValidity("");
                }}
                pattern="^[0-9\u0660-\u0669\s\(\)\+\-]+$"
                onInvalid={(e) => {
                  const inputEl = e.target as HTMLInputElement;
                  inputEl.setCustomValidity(
                    "رقم الهاتف يكون أرقام فقط"
                  );
                }}
              />
            </div>
            <div className="horizontally-aligned">
              <div className="form-card ">
                <TextInput
                  type="date"
                  label="تاريخ الميلاد"
                  name="birthDate"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
                {chosenScout && !birthDate && (
                  <small style={{ color: "#f59e0b" }}>⚠️ الكشاف ده ناقصه تاريخ الميلاد</small>
                )}
              </div>
              <div className="form-card">
                <TextInput
                  type="date"
                  label="تاريخ دخول الكشافة"
                  name="enrollDate"
                  value={enrollDate}
                  onChange={(e) => setEnrollDate(e.target.value)}
                />
              </div>
            </div>
            <div className="horizontally-aligned">
              <div className="form-card">
                <TextInput
                  type="file"
                  label="صورة شخصية"
                  name="photo"
                  value={photo}
                  onChange={(e) => {
                    setPhoto(e.target.value);
                    e.target.setCustomValidity("");
                  }}
                  onInvalid={(e) => {
                    const inputEl = e.target as HTMLInputElement;
                    inputEl.setCustomValidity(
                      "الرجاء إدخال صورة شخصية (باللغة العربية أو الإنجليزية)"
                    );
                  }}
                  disabled={true}
                />
              </div>
              <div className="form-card">
                <TextInput
                  type="file"
                  label="شهادة الميلاد"
                  name="birthCertificate"
                  value={birthCertificate}
                  onChange={(e) => {
                    setBirthCertificate(e.target.value);
                    e.target.setCustomValidity("");
                  }}
                  onInvalid={(e) => {
                    const inputEl = e.target as HTMLInputElement;
                    inputEl.setCustomValidity(
                      "الرجاء إدخال شهادة الميلاد (باللغة العربية أو الإنجليزية)"
                    );
                  }}
                  disabled={true}
                />
              </div>
            </div>
          </div>

          <Button className="insert-sector__btn Button--medium Button--primary-darker">
            تعديل
          </Button>

          {isLoadingUpdateScout && (
            <p
              style={{
                direction: "rtl",
              }}
            >
              جاري التعديل
            </p>
          )}
        </form>
      </section>
    </div>
  );
};

export default UpdateScoutPage;
