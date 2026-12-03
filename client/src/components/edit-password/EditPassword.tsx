import { FormEvent, useState } from "react";
import Button from "../common/Button";
import TextInput from "../common/Inputs";
import "./EditPassword.scss";
import PageTitle from "../common/PageTitle";
import { useChangePasswordMutation } from "../../redux/slices/usersApiSlice";
import { toast } from "react-toastify";

export default function EditPassword() {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [changePassword, { isLoading }] = useChangePasswordMutation();

  const submitHandler = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await changePassword({ oldPassword, newPassword }).unwrap();
      toast.success("تم تغيير كلمة السر بنجاح");
      setOldPassword("");
      setNewPassword("");
    } catch (err: any) {
      // One clear message with the reason (e.g. wrong old password)
      toast.error(err?.data?.arabicMessage || "حدث خطأ أثناء تغيير كلمة السر");
    }
  };

  return (
    <form onSubmit={submitHandler} className="edit-password container">
      <PageTitle title="تغيير كلمة السر" />
      <TextInput
        label="الرمز السري القديم"
        type="password"
        name="oldPassword"
        value={oldPassword}
        placeholder="********"
        onChange={(e) => setOldPassword(e.target.value)}
        required={true}
      />
      <TextInput
        label="الرمز السري الجديد"
        type="password"
        name="newPassword"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        placeholder="********"
        required={true}
      />
      <Button
        className="edit-password__btn Button--medium Button--primary-darker"
        type="submit"
      >
        تغيير كلمة السر
      </Button>
      {isLoading && <p>جاري تغيير كلمة السر</p>}
    </form>
  );
}
