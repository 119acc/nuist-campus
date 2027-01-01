import React from "react";
import { GraduationCap, CalendarClock, LogOut, Trash2, ShieldCheck } from "lucide-react";
import { when } from "./format.js";
import { classroomCache } from "./classroom-cache.js";
import { erase } from "./store.js";
import { Head } from "./pages.jsx";

/** 隐私与数据清理中心：查看并一键清理成绩 / 考试缓存与教务登录态。 */
export function PrivacyDataPanel({ ctx }) {
  const { data, finish, confirm, tip } = ctx;
  const scores = data.eduScores;
  const exams = data.eduExams;
  const native = typeof window !== "undefined" ? window.Connect : null;
  const canLogout = !!native?.clearEduSession;

  function clearCaches() {
    confirm(
      "清除本机缓存的成绩与考试数据？不会退出教务登录态，需要时可重新读取。",
      () => {
        classroomCache.clear();
        finish({ eduScores: null, eduExams: null }, "已清除成绩与考试缓存");
      },
    );
  }

  function logoutEdu() {
    if (!canLogout) {
      tip("仅 Android 版支持退出教务登录态");
      return;
    }
    confirm(
      "退出教务登录态并清除本机成绩与考试缓存？下次查询需要重新登录教务。",
      () => {
        try {
          native.clearEduSession();
        } catch {}
        classroomCache.clear();
        finish({ eduScores: null, eduExams: null }, "已退出教务登录态并清除缓存");
      },
    );
  }

  return (
    <>
      <div className="card eduHero">
        <span className="tile school">
          <ShieldCheck size={21} />
        </span>
        <span className="grow">
          <b>教务缓存与登录态</b>
          <small>成绩、考试缓存只保存在本机；登录由学校官方页面完成，不保存账号密码</small>
        </span>
      </div>

      <div className="card settings">
        <div className="line privacyRow">
          <GraduationCap size={18} />
          <span className="grow">
            成绩缓存
            <small>
              {scores?.rows?.length
                ? scores.rows.length + " 条 · 更新于 " + when(scores.at)
                : "暂无成绩缓存"}
            </small>
          </span>
        </div>
        <div className="line privacyRow">
          <CalendarClock size={18} />
          <span className="grow">
            考试缓存
            <small>
              {exams?.rows?.length
                ? exams.rows.length + " 条 · 更新于 " + when(exams.at)
                : "暂无考试缓存"}
            </small>
          </span>
        </div>
        <div className="line privacyRow">
          <ShieldCheck size={18} />
          <span className="grow">
            教务登录态
            <small>
              {canLogout
                ? "由 Android 教务窗口的登录 Cookie 保存，可在此一键退出"
                : "当前环境不支持原生教务登录态管理"}
            </small>
          </span>
        </div>
      </div>

      <p className="manageHint">
        清除缓存只删除本机保存的成绩、考试查询结果与空教室内存缓存，不会影响课表、快递、提醒与偏好；清除后可随时重新登录教务读取。
      </p>

      <div className="card settings">
        <button className="line privacyRow" onClick={clearCaches}>
          <Trash2 size={18} />
          <span className="grow">
            清除成绩与考试缓存
            <small>保留教务登录态，下次查询需要重新读取</small>
          </span>
        </button>
        <button className="line privacyRow" onClick={logoutEdu}>
          <LogOut size={18} />
          <span className="grow">
            退出教务登录态
            <small>同时清除成绩与考试缓存，下次查询需重新登录教务</small>
          </span>
        </button>
      </div>
    </>
  );
}

/** 统一隐私与数据面板：合并教务缓存 / 登录态与本地存储说明、清除全部数据。 */
export function PrivacyHubPanel({ ctx }) {
  const { data, finish, confirm, tip } = ctx;
  const scores = data.eduScores;
  const exams = data.eduExams;
  const native = typeof window !== "undefined" ? window.Connect : null;
  const canLogout = !!native?.clearEduSession;

  function clearCaches() {
    confirm(
      "清除本机缓存的成绩与考试数据？不会退出教务登录态，需要时可重新读取。",
      () => {
        classroomCache.clear();
        finish({ eduScores: null, eduExams: null }, "已清除成绩与考试缓存");
      },
    );
  }

  function logoutEdu() {
    if (!canLogout) {
      tip("仅 Android 版支持退出教务登录态");
      return;
    }
    confirm(
      "退出教务登录态并清除本机成绩与考试缓存？下次查询需要重新登录教务。",
      () => {
        try {
          native.clearEduSession();
        } catch {}
        classroomCache.clear();
        finish({ eduScores: null, eduExams: null }, "已退出教务登录态并清除缓存");
      },
    );
  }

  function clearAll() {
    confirm(
      "永久删除本机课表、包裹、记录、提醒、偏好及教务登录态？此操作无法撤销。",
      () => {
        window.Connect?.setParcelOptions?.(false, false, true);
        erase();
      },
    );
  }

  return (
    <>
      <div className="card eduHero">
        <span className="tile school">
          <ShieldCheck size={21} />
        </span>
        <span className="grow">
          <b>隐私与数据</b>
          <small>教务缓存、登录态与本机数据集中管理；不保存统一身份认证账号密码</small>
        </span>
      </div>

      <Head>教务缓存与登录态</Head>
      <div className="card settings">
        <div className="line privacyRow">
          <GraduationCap size={18} />
          <span className="grow">
            成绩缓存
            <small>
              {scores?.rows?.length
                ? scores.rows.length + " 条 · 更新于 " + when(scores.at)
                : "暂无成绩缓存"}
            </small>
          </span>
        </div>
        <div className="line privacyRow">
          <CalendarClock size={18} />
          <span className="grow">
            考试缓存
            <small>
              {exams?.rows?.length
                ? exams.rows.length + " 条 · 更新于 " + when(exams.at)
                : "暂无考试缓存"}
            </small>
          </span>
        </div>
        <div className="line privacyRow">
          <ShieldCheck size={18} />
          <span className="grow">
            教务登录态
            <small>
              {canLogout
                ? "由 Android 教务窗口的登录 Cookie 保存，可在此一键退出"
                : "当前环境不支持原生教务登录态管理"}
            </small>
          </span>
        </div>
      </div>

      <p className="manageHint">
        清除缓存只删除本机保存的成绩、考试查询结果与空教室内存缓存，不会影响课表、快递、提醒与偏好。
      </p>

      <div className="card settings">
        <button className="line privacyRow" onClick={clearCaches}>
          <Trash2 size={18} />
          <span className="grow">
            清除成绩与考试缓存
            <small>保留教务登录态，下次查询需要重新读取</small>
          </span>
        </button>
        <button className="line privacyRow" onClick={logoutEdu}>
          <LogOut size={18} />
          <span className="grow">
            退出教务登录态
            <small>同时清除成绩与考试缓存，下次查询需重新登录教务</small>
          </span>
        </button>
      </div>

      <Head>本机存储与清除</Head>
      <p>
        信大校园是独立开发的校园工具，非学校官方应用。课表、包裹、访问记录及通知缓存均保存在当前设备本地加密存储中；清除应用或浏览器数据会将这些内容删除。
      </p>
      <p>
        校园地图与通知公告直接读取学校官网公开页面，通知内容以官网原文为准；打开外部链接后适用对应网站的隐私政策。取件通知仅在授权后于手机本地识别，不会上传取件码或运单号。应用不读取、不保存统一身份认证账号密码。
      </p>
      <p>
        Android 版「清除全部本地数据」还会一并清除本地自动备份、教务窗口登录 Cookie、取件通知监听缓存和已排好的系统提醒。
      </p>
      <button className="danger" onClick={clearAll}>
        清除全部本地数据
      </button>
    </>
  );
}
