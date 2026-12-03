import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  App as AntApp,
  Button,
  DatePicker,
  ConfigProvider,
  Descriptions,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Popover,
  Select,
  Segmented,
  Table,
  Tree,
  Upload,
} from "antd";
import zhCN from "antd/es/locale/zh_CN.js";
import enUS from "antd/es/locale/en_US.js";
import dayjs from "dayjs";
import {
  AppstoreOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CloudUploadOutlined,
  FileOutlined,
  FolderFilled,
  FolderOpenOutlined,
  HistoryOutlined,
  MenuOutlined,
  MoreOutlined,
  PlusOutlined,
  RightOutlined,
  SettingOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import wordmark from "../../docs/assets/stellantis-wordmark-light.png";
import {
  currentMember,
  demoToday,
  initialEvents,
  initialFiles,
  initialFolders,
  initialProjects,
  initialRecords,
} from "./data.js";
import "antd/dist/reset.css";
import "./style.css";

// Three overview layouts on the same prototype page, selected by ?variant=A/B/C. State stays in memory.
const comparisonEnabled =
  import.meta.env.DEV || import.meta.env.MODE === "prototype";
const variantKeys = ["A", "B", "C"];
const variantNames = {
  A: ["日历优先", "Calendar first"],
  B: ["项目优先", "Projects first"],
  C: ["动态优先", "Activity first"],
};
const readVariant = () => {
  const value = new URLSearchParams(window.location.search).get("variant");
  return comparisonEnabled && variantKeys.includes(value) ? value : "A";
};
const Language = createContext((zh) => zh);
const useText = () => useContext(Language);
const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const statusNames = {
  pending: ["待判定", "Pending"],
  valid: ["有效", "Valid"],
  invalid: ["无效", "Invalid"],
};
const fieldNames = {
  vehicle: ["车辆标识", "Vehicle identifier"],
  name: ["试验名称", "Test name"],
  date: ["日期", "Date"],
  engineer: ["执行工程师", "Executing engineer"],
  battery: ["电池配置", "Battery configuration"],
  comment: ["Comment", "Comment"],
};
const eventNames = {
  register: ["登记试验数据", "Registered data"],
  upload: ["上传原始数据", "Uploaded data"],
  edit: ["修改试验信息", "Edited record"],
  validity: ["更新有效性", "Changed validity"],
  folder: ["整理项目文件", "Organized files"],
};

function DataTable(props) {
  const t = useText();
  const container = useRef(null);
  useEffect(() => {
    const scroller = container.current?.querySelector(".ant-table-content");
    if (!scroller) return;
    scroller.tabIndex = 0;
    scroller.setAttribute("role", "region");
    scroller.setAttribute(
      "aria-label",
      t("数据表，可横向滚动", "Data table, horizontally scrollable"),
    );
  });
  return (
    <div className="table-region" ref={container}>
      <Table {...props} sticky={{ offsetHeader: 70 }} />
    </div>
  );
}

function Status({ value }) {
  const t = useText();
  return (
    <span className={`status status-${value}`}>
      <i />
      {t(...statusNames[value])}
    </span>
  );
}

function Calendar({
  month,
  setMonth,
  selected,
  setSelected,
  events,
  language,
}) {
  const t = useText();
  const grid = useRef(null);
  const year = month.getFullYear();
  const monthNumber = month.getMonth();
  const start = new Date(year, monthNumber, 1);
  const offset = (start.getDay() + 6) % 7;
  const days = Array.from(
    { length: 42 },
    (_, index) => new Date(year, monthNumber, index - offset + 1),
  );
  const moveMonth = (amount) => {
    const next = new Date(year, monthNumber + amount, 1);
    setMonth(next);
    setSelected(dateKey(next));
  };
  const selectDay = (day) => {
    setSelected(dateKey(day));
    if (day.getMonth() !== monthNumber)
      setMonth(new Date(day.getFullYear(), day.getMonth(), 1));
  };
  const onDayKey = (event, day) => {
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate() + moves[event.key],
    );
    selectDay(next);
    requestAnimationFrame(() =>
      grid.current?.querySelector(`[data-date="${dateKey(next)}"]`)?.focus(),
    );
  };
  return (
    <section
      className="calendar-section"
      aria-label={t("操作日历", "Activity calendar")}
    >
      <div className="section-header">
        <h2>
          <CalendarOutlined aria-hidden="true" />
          {new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
            year: "numeric",
            month: "long",
          }).format(month)}
        </h2>
        <div className="calendar-actions">
          <Button
            size="small"
            onClick={() => {
              setMonth(new Date(demoToday));
              setSelected(dateKey(demoToday));
            }}
          >
            {t("今天", "Today")}
          </Button>
          <Button
            type="text"
            size="small"
            icon={<ArrowLeftOutlined aria-hidden="true" />}
            aria-label={t("上个月", "Previous month")}
            onClick={() => moveMonth(-1)}
          />
          <Button
            type="text"
            size="small"
            icon={<ArrowRightOutlined aria-hidden="true" />}
            aria-label={t("下个月", "Next month")}
            onClick={() => moveMonth(1)}
          />
        </div>
      </div>
      <div className="weekdays" aria-hidden="true">
        {t(
          ["一", "二", "三", "四", "五", "六", "日"],
          ["M", "T", "W", "T", "F", "S", "S"],
        ).map((day, index) => (
          <span key={index}>{day}</span>
        ))}
      </div>
      <div className="calendar-grid" ref={grid}>
        {days.map((day) => {
          const key = dateKey(day);
          const activity = events.filter((item) => item.date === key);
          const outside = day.getMonth() !== monthNumber;
          return (
            <button
              key={key}
              data-date={key}
              type="button"
              tabIndex={selected === key ? 0 : -1}
              aria-pressed={selected === key}
              aria-current={key === dateKey(demoToday) ? "date" : undefined}
              aria-label={`${key}, ${activity.length} ${t("条变更", "changes")}`}
              className={`day ${outside ? "outside" : ""} ${selected === key ? "selected" : ""}`}
              onClick={() => selectDay(day)}
              onKeyDown={(event) => onDayKey(event, day)}
            >
              <span>{day.getDate()}</span>
              <span className="day-dots" aria-hidden="true">
                {[...new Set(activity.map((item) => item.type))]
                  .slice(0, 3)
                  .map((type) => (
                    <i className={`dot-${type}`} key={type} />
                  ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="calendar-legend">
        <span>
          <i className="dot-register" />
          {t("登记", "Registration")}
        </span>
        <span>
          <i className="dot-upload" />
          {t("上传", "Upload")}
        </span>
        <span>
          <i className="dot-edit" />
          {t("修改与判定", "Edits & validity")}
        </span>
      </div>
    </section>
  );
}

function Activity({ events, selected, onOpen, projects }) {
  const t = useText();
  const entries = events
    .filter((event) => event.date === selected)
    .sort((a, b) => b.time.localeCompare(a.time));
  return (
    <section className="activity-section">
      <div className="section-header">
        <h2>{t("当日变更", "Daily activity")}</h2>
        <span className="quiet-count">
          {entries.length} {t("项", "changes")}
        </span>
      </div>
      <p className="activity-date">{selected.replaceAll("-", ".")}</p>
      <div className="activity-list">
        {entries.length ? (
          entries.map((event) => (
            <button
              className="activity-item"
              key={event.id}
              onClick={() => onOpen(event)}
            >
              <span className={`event-icon event-${event.type}`}>
                {event.type === "upload" ? (
                  <CloudUploadOutlined aria-hidden="true" />
                ) : event.type === "register" ? (
                  <PlusOutlined aria-hidden="true" />
                ) : event.type === "validity" ? (
                  <CheckCircleOutlined aria-hidden="true" />
                ) : (
                  <HistoryOutlined aria-hidden="true" />
                )}
              </span>
              <span className="activity-copy">
                <strong>{t(...eventNames[event.type])}</strong>
                <span>{event.detail}</span>
                <small>
                  {
                    projects.find((project) => project.id === event.projectId)
                      ?.name
                  }{" "}
                  · {event.actor}
                </small>
              </span>
              <time>{event.time}</time>
            </button>
          ))
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t("这一天还没有变更", "No changes on this day")}
          />
        )}
      </div>
    </section>
  );
}

function ProjectCards({ projects, records, files, onOpen, onCreate }) {
  const t = useText();
  return (
    <section className="projects-section">
      <div className="section-header">
        <h2>
          {t("项目", "Projects")}
          <span className="quiet-count">{projects.length}</span>
        </h2>
        <Button icon={<PlusOutlined aria-hidden="true" />} onClick={onCreate}>
          {t("新建项目", "New project")}
        </Button>
      </div>
      <div className="project-grid">
        {projects.map((item) => (
          <button
            className="project-card"
            key={item.id}
            onClick={() => onOpen(item.id)}
          >
            <div className="project-card-top">
              <span className="project-folder">
                <FolderFilled aria-hidden="true" />
              </span>
              <ArrowRightOutlined aria-hidden="true" />
            </div>
            <h3>{item.name}</h3>
            <p>
              {item.description ||
                t("项目资料与试验登记", "Project materials and test records")}
            </p>
            <div className="project-stats">
              <span>
                {
                  records.filter((record) => record.projectId === item.id)
                    .length
                }{" "}
                {t("笔登记", "records")}
              </span>
              <span>
                {files.filter((file) => file.projectId === item.id).length}{" "}
                {t("个文件", "files")}
              </span>
            </div>
            <div className="project-updated">
              {t("最近更新", "Updated")}
              <time>{item.updated}</time>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

export function OverviewVariantA({ calendar, activity, projectProps }) {
  return (
    <div className="variant-a">
      <div className="calendar-card">
        {calendar}
        {activity}
      </div>
      <ProjectCards {...projectProps} />
    </div>
  );
}

export function OverviewVariantB({ calendar, activity, projectProps }) {
  const t = useText();
  const { projects, records, files, onOpen, onCreate } = projectProps;
  return (
    <div className="variant-b">
      <section className="project-directory">
        <div className="section-header">
          <h2>
            {t("项目", "Projects")}
            <span className="quiet-count">{projects.length}</span>
          </h2>
          <Button icon={<PlusOutlined aria-hidden="true" />} onClick={onCreate}>
            {t("新建项目", "New project")}
          </Button>
        </div>
        <ul className="project-rows">
          {projects.map((item) => (
            <li key={item.id}>
              <button className="project-row" onClick={() => onOpen(item.id)}>
                <span className="project-folder">
                  <FolderFilled aria-hidden="true" />
                </span>
                <span className="project-row-copy">
                  <strong>{item.name}</strong>
                  <span>
                    {item.description ||
                      t(
                        "项目资料与试验登记",
                        "Project materials and test records",
                      )}
                  </span>
                  <span className="row-stats">
                    {records.filter((r) => r.projectId === item.id).length}{" "}
                    {t("笔登记", "records")} ·{" "}
                    {files.filter((f) => f.projectId === item.id).length}{" "}
                    {t("个文件", "files")}
                  </span>
                </span>
                <span className="row-date">
                  {t("最近更新", "Updated")}
                  <time>{item.updated}</time>
                </span>
                <ArrowRightOutlined aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="context-column">
        {calendar}
        {activity}
      </div>
    </div>
  );
}

function WeekNavigator({ selected, onSelect, events, calendar }) {
  const t = useText();
  const date = new Date(`${selected}T00:00:00`);
  const monday = new Date(date);
  monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const days = Array.from(
    { length: 7 },
    (_, i) =>
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
  );
  const moveWeek = (amount) => {
    const next = new Date(date);
    next.setDate(next.getDate() + amount * 7);
    onSelect(dateKey(next));
  };
  return (
    <section className="week-navigator">
      <div className="section-header">
        <h2>{t("操作日历", "Activity calendar")}</h2>
        <div className="calendar-actions">
          <Button
            type="text"
            aria-label={t("上一周", "Previous week")}
            icon={<ArrowLeftOutlined aria-hidden="true" />}
            onClick={() => moveWeek(-1)}
          />
          <Popover
            trigger="click"
            placement="bottomRight"
            content={<div className="month-popover">{calendar}</div>}
          >
            <Button icon={<CalendarOutlined aria-hidden="true" />}>
              {t("月历", "Month")}
            </Button>
          </Popover>
          <Button
            type="text"
            aria-label={t("下一周", "Next week")}
            icon={<ArrowRightOutlined aria-hidden="true" />}
            onClick={() => moveWeek(1)}
          />
        </div>
      </div>
      <div className="week-strip">
        {days.map((day, i) => {
          const key = dateKey(day);
          const count = events.filter((e) => e.date === key).length;
          return (
            <button
              type="button"
              key={key}
              aria-pressed={key === selected}
              onClick={() => onSelect(key)}
              className={key === selected ? "selected" : ""}
            >
              <span>
                {
                  t(
                    ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
                    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
                  )[i]
                }
              </span>
              <strong>{day.getDate()}</strong>
              <small>
                {count ? `${count} ${t("项变更", "changes")}` : "—"}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function OverviewVariantC({
  calendar,
  activity,
  projectProps,
  selected,
  onSelect,
  events,
}) {
  return (
    <div className="variant-c">
      <WeekNavigator
        selected={selected}
        onSelect={onSelect}
        events={events}
        calendar={calendar}
      />
      <div className="activity-workspace">
        {activity}
        <ProjectCards {...projectProps} />
      </div>
    </div>
  );
}

function PrototypeSwitcher({ current, onChange, selected, filter }) {
  const t = useText();
  const move = (amount) =>
    onChange(
      variantKeys[
        (variantKeys.indexOf(current) + amount + variantKeys.length) %
          variantKeys.length
      ],
    );
  return (
    <nav
      className="prototype-switcher"
      aria-label={t("原型方案切换", "Prototype variants")}
    >
      <button
        type="button"
        aria-label={t("上一个方案", "Previous variant")}
        onClick={() => move(-1)}
      >
        <ArrowLeftOutlined aria-hidden="true" />
      </button>
      <div className="variant-caption" role="status">
        <strong>
          {current} · {t(...variantNames[current])}
        </strong>
        <small>
          {selected} · {filter}
        </small>
      </div>
      <button
        type="button"
        aria-label={t("下一个方案", "Next variant")}
        onClick={() => move(1)}
      >
        <ArrowRightOutlined aria-hidden="true" />
      </button>
    </nav>
  );
}

function Prototype() {
  const [language, setLanguage] = useState("zh");
  const t = (zh, en) => (language === "zh" ? zh : en);
  return (
    <Language.Provider value={t}>
      <ConfigProvider
        button={{ autoInsertSpace: false }}
        locale={language === "zh" ? zhCN : enUS}
        theme={{
          token: {
            colorPrimary: "#243882",
            fontFamily:
              'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
            borderRadius: 8,
            controlHeight: 34,
            colorText: "#202530",
            colorTextSecondary: "#717783",
            colorBorder: "#dce0e7",
            colorBgContainer: "#ffffff",
            fontSize: 13,
          },
          components: {
            Table: {
              headerBg: "#f6f7f9",
              headerColor: "#626a78",
              rowHoverBg: "#f4f6fc",
              cellPaddingBlock: 15,
            },
            Drawer: { footerPaddingBlock: 16 },
            Button: {
              defaultShadow: "0 1px 2px #20253008",
              primaryShadow: "0 2px 3px #24388218",
            },
          },
        }}
      >
        <AntApp>
          <Workspace language={language} setLanguage={setLanguage} />
        </AntApp>
      </ConfigProvider>
    </Language.Provider>
  );
}

function Workspace({ language, setLanguage }) {
  const t = useText();
  const { message, modal } = AntApp.useApp();
  const [projects, setProjects] = useState(initialProjects);
  const [records, setRecords] = useState(initialRecords);
  const [files, setFiles] = useState(initialFiles);
  const [folders, setFolders] = useState(initialFolders);
  const [events, setEvents] = useState(initialEvents);
  const [projectId, setProjectId] = useState(null);
  const [variant, setVariant] = useState(readVariant);
  const changeVariant = (value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("variant", value);
    window.history.replaceState(null, "", url);
    setVariant(value);
  };
  useEffect(() => {
    if (!comparisonEnabled || projectId) return;
    const onKey = (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (
        event.target.closest(
          'input, textarea, select, [contenteditable], .calendar-section, .week-navigator, .ant-select, [role="dialog"], .ant-popover, .ant-drawer',
        )
      )
        return;
      if (
        document.querySelector(
          '.ant-modal-wrap:not([style*="display: none"]), .ant-drawer-open',
        )
      )
        return;
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      changeVariant(
        variantKeys[
          (variantKeys.indexOf(variant) + direction + variantKeys.length) %
            variantKeys.length
        ],
      );
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant, projectId]);
  const [section, setSection] = useState("ledger");
  const [overviewFilter, setOverviewFilter] = useState("all");
  const [month, setMonth] = useState(new Date(demoToday));
  const [selectedDate, setSelectedDate] = useState(dateKey(demoToday));
  const [query, setQuery] = useState("");
  const [composing, setComposing] = useState(false);
  useEffect(() => {
    if (composing) return;
    const timer = setTimeout(() => setSearching(Boolean(query.trim())), 300);
    return () => clearTimeout(timer);
  }, [query, composing]);
  const [searching, setSearching] = useState(false);
  const [validityFilter, setValidityFilter] = useState("all");
  const [activeRecordId, setActiveRecordId] = useState(null);
  const [drawerTab, setDrawerTab] = useState("details");
  const [recordForm, setRecordForm] = useState(null);
  const [nameAction, setNameAction] = useState(null);
  const [activeFolder, setActiveFolder] = useState(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [form] = Form.useForm();
  const [nameForm] = Form.useForm();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [projectId]);
  const project = projects.find((item) => item.id === projectId);
  const activeRecord = records.find((record) => record.id === activeRecordId);
  const projectRecords = records.filter(
    (record) => record.projectId === projectId,
  );
  const projectFiles = files.filter((file) => file.projectId === projectId);
  const projectFolders = folders.filter(
    (folder) => folder.projectId === projectId,
  );
  const visibleProjects = projects.filter(
    (item) => overviewFilter === "all" || item.id === overviewFilter,
  );
  const visibleEvents = events.filter(
    (item) => overviewFilter === "all" || item.projectId === overviewFilter,
  );
  const searchTerm = query.trim().toLocaleLowerCase();
  const matchedRecords = projectRecords.filter((record) =>
    `${record.vehicle} ${record.name}`.toLocaleLowerCase().includes(searchTerm),
  );
  const matchedFiles = projectFiles.filter((file) => {
    const record = records.find((item) => item.id === file.recordId);
    return `${file.name} ${record?.vehicle ?? ""} ${record?.name ?? ""}`
      .toLocaleLowerCase()
      .includes(searchTerm);
  });

  const addEvent = (type, detail, recordId = null, changes = {}) => {
    setEvents((items) => [
      {
        id: crypto.randomUUID(),
        projectId,
        recordId,
        date: dateKey(demoToday),
        time: "16:45",
        type,
        detail,
        actor: currentMember,
        ...changes,
      },
      ...items,
    ]);
  };
  const openProject = (id, view = "ledger") => {
    setProjectId(id);
    setSection(view);
    setQuery("");
    setSearching(false);
    setActiveFolder(null);
    setMobileNav(false);
  };
  const openRecord = (id) => {
    setActiveRecordId(id);
    setRecordForm(null);
    setDrawerTab("details");
  };
  const newRecord = () => {
    setActiveRecordId(null);
    setRecordForm("create");
    form.resetFields();
  };
  const editRecord = () => {
    setRecordForm("edit");
    form.setFieldsValue(activeRecord);
  };
  const closeDrawer = () => {
    setActiveRecordId(null);
    setRecordForm(null);
  };
  const submitRecord = (values) => {
    if (recordForm === "edit") {
      const changes = Object.keys(values)
        .filter((key) => (activeRecord[key] ?? "") !== (values[key] ?? ""))
        .map((key) => ({
          field: key,
          before: activeRecord[key] || "—",
          after: values[key] || "—",
        }));
      setRecords((items) =>
        items.map((item) =>
          item.id === activeRecordId ? { ...item, ...values } : item,
        ),
      );
      if (changes.length)
        addEvent("edit", values.name, activeRecordId, { changes });
    } else {
      const id = crypto.randomUUID();
      setRecords((items) => [
        {
          ...values,
          id,
          projectId,
          validity: "pending",
          submittedBy: currentMember,
        },
        ...items,
      ]);
      addEvent("register", `${values.vehicle} · ${values.name}`, id);
      setActiveRecordId(id);
    }
    setRecordForm(null);
    message.success(
      t("记录已保存在本次预览中", "Record saved for this preview"),
    );
  };
  const judge = (validity) => {
    if (activeRecord.submittedBy !== currentMember) return;
    addEvent("validity", activeRecord.name, activeRecord.id, {
      before: t(...statusNames[activeRecord.validity]),
      after: t(...statusNames[validity]),
    });
    setRecords((items) =>
      items.map((item) =>
        item.id === activeRecord.id ? { ...item, validity } : item,
      ),
    );
  };
  const addFile = (file, recordId = null) => {
    const id = crypto.randomUUID();
    const newFile = {
      id,
      projectId,
      recordId,
      folderId: recordId ? `${projectId}-data` : activeFolder,
      name: file.name,
      size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      date: dateKey(demoToday),
      owner: currentMember,
    };
    setFiles((items) => [...items, newFile]);
    addEvent("upload", file.name, recordId);
    message.success(
      t("已加入预览，仅保留文件信息", "Added to preview; file metadata only"),
    );
    return false;
  };
  const folderTrail = (id) => {
    const trail = [];
    for (
      let folder = folders.find((item) => item.id === id);
      folder;
      folder = folders.find((item) => item.id === folder.parentId)
    )
      trail.unshift(folder);
    return trail;
  };
  const treeData = (parent = null) =>
    projectFolders
      .filter((item) => item.parentId === parent)
      .map((item) => ({
        key: item.id,
        title: item.name,
        icon: <FolderFilled aria-hidden="true" />,
        children: treeData(item.id),
      }));
  const showNameDialog = (kind, item = null) => {
    setNameAction({ kind, item });
    nameForm.setFieldsValue({
      name: kind === "rename" ? item.name : "",
      folderId: null,
    });
  };
  const submitName = (values) => {
    if (nameAction.kind === "project") {
      const id = crypto.randomUUID();
      setProjects((items) => [
        ...items,
        { id, name: values.name, description: "", updated: dateKey(demoToday) },
      ]);
      setFolders((items) => [
        ...items,
        { id: `${id}-data`, projectId: id, parentId: null, name: "试验数据" },
      ]);
    } else if (nameAction.kind === "folder") {
      setFolders((items) => [
        ...items,
        {
          id: crypto.randomUUID(),
          projectId,
          parentId: activeFolder,
          name: values.name,
        },
      ]);
      addEvent("folder", `${t("新建文件夹", "New folder")} ${values.name}`);
    } else if (nameAction.kind === "rename") {
      setFolders((items) =>
        items.map((item) =>
          item.id === nameAction.item.id
            ? { ...item, name: values.name }
            : item,
        ),
      );
      addEvent("folder", `${nameAction.item.name} → ${values.name}`, null, {
        before: nameAction.item.name,
        after: values.name,
      });
    } else if (nameAction.kind === "move") {
      setFiles((items) =>
        items.map((item) =>
          item.id === nameAction.item.id
            ? { ...item, folderId: values.folderId }
            : item,
        ),
      );
      addEvent("folder", nameAction.item.name, nameAction.item.recordId, {
        before: folderTrail(nameAction.item.folderId)
          .map((item) => item.name)
          .join("/"),
        after: folderTrail(values.folderId)
          .map((item) => item.name)
          .join("/"),
      });
    }
    setNameAction(null);
    message.success(t("已更新本次预览", "Preview updated"));
  };
  const explainDownload = () =>
    message.info(
      t(
        "这是交互预览；实际文件下载将在正式程序中完成。",
        "This is an interactive preview. File downloads belong to the application.",
      ),
    );
  const openFile = (file) =>
    modal.info({
      title: file.name,
      icon: <FileOutlined aria-hidden="true" />,
      content: (
        <div className="file-dialog-copy">
          <p>
            {t("文件大小", "Size")}　{file.size}
          </p>
          <p>
            {t("上传人", "Uploaded by")}　{file.owner}
          </p>
          <p>
            {t("所在位置", "Location")}　{project?.name} /{" "}
            {folderTrail(file.folderId)
              .map((item) => item.name)
              .join(" / ")}
          </p>
          {file.recordId && (
            <Button
              type="link"
              onClick={() => {
                Modal.destroyAll();
                openRecord(file.recordId);
              }}
            >
              {t("查看关联登记", "Open linked record")}
            </Button>
          )}
        </div>
      ),
    });
  const recordColumns = [
    {
      title: t("车辆标识", "Vehicle"),
      dataIndex: "vehicle",
      fixed: "left",
      rowScope: "row",
      width: 120,
      render: (value) => <span className="vehicle-cell">{value}</span>,
    },
    {
      title: t("试验名称", "Test name"),
      dataIndex: "name",
      width: 185,
      render: (value, record) => (
        <button className="record-link" onClick={() => openRecord(record.id)}>
          {value}
        </button>
      ),
    },
    {
      title: t("日期", "Date"),
      dataIndex: "date",
      width: 110,
      render: (value) => value || "—",
    },
    {
      title: t("工程师", "Engineer"),
      dataIndex: "engineer",
      width: 90,
      render: (value) => value || "—",
    },
    {
      title: t("电池配置", "Battery"),
      dataIndex: "battery",
      width: 150,
      render: (value) => value || "—",
    },
    {
      title: t("有效性", "Validity"),
      dataIndex: "validity",
      width: 100,
      render: (value) => <Status value={value} />,
    },
    {
      title: t("附件", "Files"),
      width: 65,
      render: (_, record) => (
        <button className="file-count" onClick={() => openRecord(record.id)}>
          {files.filter((file) => file.recordId === record.id).length}
        </button>
      ),
    },
    { title: "Comment", dataIndex: "comment", width: 210, ellipsis: true },
  ];
  const fileColumns = [
    {
      title: t("名称", "Name"),
      dataIndex: "name",
      render: (value, file) => (
        <button className="file-name" onClick={() => openFile(file)}>
          <span className="file-type">
            <FileOutlined aria-hidden="true" />
          </span>
          {value}
        </button>
      ),
    },
    { title: t("大小", "Size"), dataIndex: "size", width: 90 },
    { title: t("上传日期", "Uploaded"), dataIndex: "date", width: 110 },
    {
      title: t("关联登记", "Record"),
      width: 120,
      render: (_, file) =>
        file.recordId ? (
          <Button
            type="link"
            size="small"
            onClick={() => openRecord(file.recordId)}
          >
            {t("查看登记", "View record")}
          </Button>
        ) : (
          "—"
        ),
    },
    {
      title: "",
      width: 48,
      render: (_, file) => (
        <Dropdown
          menu={{
            items: [
              {
                key: "move",
                label: t("移动到…", "Move to…"),
                onClick: () => showNameDialog("move", file),
              },
              {
                key: "download",
                label: t("下载", "Download"),
                onClick: explainDownload,
              },
            ],
          }}
        >
          <Button
            type="text"
            icon={<MoreOutlined aria-hidden="true" />}
            aria-label={t("文件操作", "File actions")}
          />
        </Dropdown>
      ),
    },
  ];

  const overviewProps = {
    calendar: (
      <Calendar
        month={month}
        setMonth={setMonth}
        selected={selectedDate}
        setSelected={setSelectedDate}
        events={visibleEvents}
        language={language}
      />
    ),
    activity: (
      <Activity
        events={visibleEvents}
        selected={selectedDate}
        projects={projects}
        onOpen={(event) => {
          openProject(event.projectId, event.recordId ? "ledger" : "files");
          if (event.recordId) openRecord(event.recordId);
        }}
      />
    ),
    projectProps: {
      projects: visibleProjects,
      records,
      files,
      onOpen: openProject,
      onCreate: () => showNameDialog("project"),
    },
    selected: selectedDate,
    onSelect: (value) => {
      setSelectedDate(value);
      setMonth(new Date(`${value}T00:00:00`));
    },
    events: visibleEvents,
  };

  const sidebar = (
    <>
      <div className="brand">
        <span
          className="brand-logo"
          role="img"
          aria-label="Stellantis"
          style={{ "--wordmark": `url("${wordmark}")` }}
        />
      </div>
      <nav
        className="side-navigation"
        aria-label={t("主导航", "Main navigation")}
      >
        <button
          className={`side-link ${!project ? "active" : ""}`}
          onClick={() => {
            setProjectId(null);
            setQuery("");
            setSearching(false);
            setMobileNav(false);
          }}
        >
          <AppstoreOutlined aria-hidden="true" />
          {t("总览", "Overview")}
        </button>
        <div className="side-projects">
          <Button
            className="project-create"
            type="text"
            size="small"
            icon={<PlusOutlined aria-hidden="true" />}
            aria-label={t("新建项目", "New project")}
            onClick={() => showNameDialog("project")}
          />
          <details className="project-disclosure" open>
            <summary>
              <RightOutlined className="disclosure-arrow" aria-hidden="true" />
              <FolderOpenOutlined aria-hidden="true" />
              <span>{t("项目", "Projects")}</span>
            </summary>
            {projects.map((item) => (
              <button
                key={item.id}
                className={`side-link project-link ${projectId === item.id ? "active" : ""}`}
                onClick={() => openProject(item.id)}
              >
                <FolderFilled aria-hidden="true" />
                <span>{item.name}</span>
              </button>
            ))}
          </details>
        </div>
      </nav>
      <div className="side-bottom">
        <div className="preview-note">
          <span className="live-dot" />
          {t("交互预览 · 示例数据", "Interactive preview · sample data")}
        </div>
        <div className="account-row">
          <span className="avatar">Y</span>
          <span>
            <strong>Yongkang</strong>
            <small>{t("团队成员", "Team member")}</small>
          </span>
          <Button
            type="text"
            icon={<SettingOutlined aria-hidden="true" />}
            aria-label={t("预览说明", "About this preview")}
            onClick={() =>
              message.info(
                t(
                  "操作仅影响本页内存，刷新后恢复示例数据。",
                  "Changes stay in memory and reset on reload.",
                ),
              )
            }
          />
        </div>
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {t("跳到主内容", "Skip to content")}
      </a>
      <aside className="sidebar">{sidebar}</aside>
      <Drawer
        open={mobileNav}
        onClose={() => setMobileNav(false)}
        placement="left"
        width={260}
        className="mobile-sidebar"
        title={t("导航", "Navigation")}
      >
        {sidebar}
      </Drawer>
      <main className="main-area" id="main">
        <header className="toolbar">
          <div className="toolbar-location">
            <Button
              className="mobile-menu"
              type="text"
              icon={<MenuOutlined aria-hidden="true" />}
              aria-label={t("展开导航", "Open navigation")}
              onClick={() => setMobileNav(true)}
            />
            <span className="product-name">STLA-TDM</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{project?.name ?? t("总览", "Overview")}</strong>
          </div>
          <div className="toolbar-actions">
            <span className="today-label">2026.12.02</span>
            <Button
              type="text"
              className="locale-button"
              onClick={() => {
                setLanguage(language === "zh" ? "en" : "zh");
                document.documentElement.lang =
                  language === "zh" ? "en" : "zh-CN";
              }}
            >
              {language === "zh" ? "EN" : "中文"}
            </Button>
          </div>
        </header>
        {!project ? (
          <div className="page-content overview">
            <div className="page-title-row">
              <div>
                <h1 tabIndex={-1}>{t("总览", "Overview")}</h1>
              </div>
              <Select
                aria-label={t("按项目筛选", "Filter by project")}
                value={overviewFilter}
                onChange={setOverviewFilter}
                options={[
                  { value: "all", label: t("全部项目", "All projects") },
                  ...projects.map((item) => ({
                    value: item.id,
                    label: item.name,
                  })),
                ]}
              />
            </div>
            {variant === "A" && <OverviewVariantA {...overviewProps} />}
            {variant === "B" && <OverviewVariantB {...overviewProps} />}
            {variant === "C" && <OverviewVariantC {...overviewProps} />}
            {comparisonEnabled && (
              <PrototypeSwitcher
                current={variant}
                onChange={changeVariant}
                selected={selectedDate}
                filter={
                  overviewFilter === "all"
                    ? t("全部项目", "All projects")
                    : projects.find((item) => item.id === overviewFilter)?.name
                }
              />
            )}
          </div>
        ) : (
          <div className="page-content project-page">
            <div className="page-title-row">
              <div>
                <h1 tabIndex={-1}>{project.name}</h1>
                <p>
                  {project.description ||
                    t(
                      "项目资料与试验登记",
                      "Project materials and test records",
                    )}
                </p>
              </div>
            </div>
            <div className="project-toolbar">
              <Segmented
                aria-label={t("项目视图", "Project view")}
                value={section}
                onChange={(value) => {
                  setSection(value);
                  setSearching(false);
                }}
                options={[
                  {
                    label: (
                      <span>
                        <UnorderedListOutlined aria-hidden="true" />{" "}
                        {t("试验登记", "Test records")}
                      </span>
                    ),
                    value: "ledger",
                  },
                  {
                    label: (
                      <span>
                        <FolderOpenOutlined aria-hidden="true" />{" "}
                        {t("项目文件", "Project files")}
                      </span>
                    ),
                    value: "files",
                  },
                ]}
              />
              <Input.Search
                allowClear
                placeholder={t(
                  "搜索车辆、试验名称或文件名",
                  "Search vehicle, test, or file name",
                )}
                aria-label={t("项目统一搜索", "Project search")}
                onCompositionStart={() => setComposing(true)}
                onCompositionEnd={() => setComposing(false)}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (!event.target.value) setSearching(false);
                }}
                onSearch={() => setSearching(Boolean(query.trim()))}
              />
            </div>
            {searching ? (
              <section className="search-results">
                <div className="content-heading">
                  <h2>
                    {t("搜索结果", "Search results")}{" "}
                    <span className="search-term">“{query}”</span>
                  </h2>
                  <Button
                    onClick={() => {
                      setSearching(false);
                      setQuery("");
                    }}
                  >
                    {t("清除搜索", "Clear search")}
                  </Button>
                </div>
                <h3>
                  {t("试验记录", "Test records")}{" "}
                  <span>{matchedRecords.length}</span>
                </h3>
                <DataTable
                  rowKey="id"
                  columns={recordColumns}
                  dataSource={matchedRecords}
                  scroll={{ x: 1130 }}
                  pagination={false}
                  size="small"
                />
                <h3>
                  {t("项目文件", "Project files")}{" "}
                  <span>{matchedFiles.length}</span>
                </h3>
                <DataTable
                  rowKey="id"
                  columns={fileColumns}
                  dataSource={matchedFiles}
                  scroll={{ x: 700 }}
                  pagination={false}
                />
              </section>
            ) : section === "ledger" ? (
              <section className="ledger-content">
                <div className="content-heading">
                  <div>
                    <h2>
                      {t("试验登记", "Test records")}
                      <span className="quiet-count">
                        {projectRecords.length} {t("笔", "entries")}
                      </span>
                    </h2>
                  </div>
                  <div className="ledger-actions">
                    <Select
                      aria-label={t("按有效性筛选", "Filter by validity")}
                      value={validityFilter}
                      onChange={setValidityFilter}
                      options={[
                        { value: "all", label: t("全部状态", "All statuses") },
                        ...Object.keys(statusNames).map((value) => ({
                          value,
                          label: t(...statusNames[value]),
                        })),
                      ]}
                    />
                    <Button
                      type="primary"
                      icon={<PlusOutlined aria-hidden="true" />}
                      onClick={newRecord}
                    >
                      {t("新增登记", "New record")}
                    </Button>
                  </div>
                </div>
                <DataTable
                  rowKey="id"
                  columns={recordColumns}
                  dataSource={projectRecords.filter(
                    (record) =>
                      validityFilter === "all" ||
                      record.validity === validityFilter,
                  )}
                  scroll={{ x: 1130 }}
                  pagination={{ pageSize: 8, hideOnSinglePage: true }}
                  locale={{
                    emptyText: (
                      <Empty
                        description={t("还没有试验记录", "No test records yet")}
                      />
                    ),
                  }}
                />
              </section>
            ) : (
              <section className="files-content">
                <div className="content-heading">
                  <h2>{t("项目文件", "Project files")}</h2>
                  <div className="file-actions">
                    <Button
                      icon={<PlusOutlined aria-hidden="true" />}
                      onClick={() => showNameDialog("folder")}
                    >
                      {t("新建文件夹", "New folder")}
                    </Button>
                    <Upload
                      showUploadList={false}
                      multiple
                      beforeUpload={(file) => addFile(file)}
                    >
                      <Button
                        type="primary"
                        icon={<CloudUploadOutlined aria-hidden="true" />}
                      >
                        {t("上传文件", "Upload files")}
                      </Button>
                    </Upload>
                  </div>
                </div>
                <div className="file-browser">
                  <div className="folder-navigation">
                    <button
                      className={`folder-root ${activeFolder === null ? "active" : ""}`}
                      onClick={() => setActiveFolder(null)}
                    >
                      <FolderOpenOutlined aria-hidden="true" />
                      {t("全部项目文件", "All project files")}
                    </button>
                    <Tree
                      showIcon
                      blockNode
                      selectedKeys={activeFolder ? [activeFolder] : []}
                      defaultExpandAll
                      treeData={treeData()}
                      onSelect={(keys) => setActiveFolder(keys[0] ?? null)}
                    />
                  </div>
                  <div className="folder-content">
                    <div className="folder-breadcrumb">
                      <button onClick={() => setActiveFolder(null)}>
                        {project.name}
                      </button>
                      {folderTrail(activeFolder).map((item) => (
                        <React.Fragment key={item.id}>
                          <span>/</span>
                          <button onClick={() => setActiveFolder(item.id)}>
                            {item.name}
                          </button>
                        </React.Fragment>
                      ))}
                      {activeFolder && (
                        <Button
                          type="text"
                          size="small"
                          onClick={() =>
                            showNameDialog(
                              "rename",
                              folders.find((item) => item.id === activeFolder),
                            )
                          }
                        >
                          {t("重命名", "Rename")}
                        </Button>
                      )}
                    </div>
                    <div className="subfolders">
                      {projectFolders
                        .filter((folder) => folder.parentId === activeFolder)
                        .map((folder) => (
                          <button
                            key={folder.id}
                            onClick={() => setActiveFolder(folder.id)}
                          >
                            <FolderFilled aria-hidden="true" />
                            <span>{folder.name}</span>
                            <ArrowRightOutlined aria-hidden="true" />
                          </button>
                        ))}
                    </div>
                    <DataTable
                      rowKey="id"
                      columns={fileColumns}
                      dataSource={projectFiles.filter(
                        (file) =>
                          activeFolder === null ||
                          file.folderId === activeFolder,
                      )}
                      scroll={{ x: 660 }}
                      pagination={false}
                      locale={{
                        emptyText: (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description={t(
                              "文件夹内还没有文件",
                              "No files in this folder",
                            )}
                          />
                        ),
                      }}
                    />
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
      <Drawer
        className="record-drawer"
        open={Boolean(activeRecord || recordForm)}
        onClose={closeDrawer}
        width={620}
        title={
          <div>
            <span className="drawer-context">{project?.name}</span>
            <strong>
              {recordForm
                ? t(
                    recordForm === "create" ? "新增登记" : "编辑登记",
                    recordForm === "create" ? "New record" : "Edit record",
                  )
                : activeRecord?.name}
            </strong>
          </div>
        }
        footer={
          recordForm ? (
            <div className="drawer-footer">
              <Button
                onClick={() => {
                  if (recordForm === "edit") setRecordForm(null);
                  else closeDrawer();
                }}
              >
                {t("取消", "Cancel")}
              </Button>
              <Button type="primary" onClick={() => form.submit()}>
                {t("保存登记", "Save record")}
              </Button>
            </div>
          ) : null
        }
      >
        {recordForm ? (
          <Form
            form={form}
            layout="vertical"
            requiredMark="optional"
            onFinish={submitRecord}
            className="record-form"
          >
            <div className="form-pair">
              <Form.Item
                name="vehicle"
                label={t("车辆标识", "Vehicle identifier")}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: t("请填写车辆标识", "Enter a vehicle identifier"),
                  },
                ]}
              >
                <Input placeholder="F1_051111" />
              </Form.Item>
              <Form.Item
                name="name"
                label={t("试验名称", "Test name")}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: t("请填写试验名称", "Enter a test name"),
                  },
                ]}
              >
                <Input placeholder="23°C DC Charging" />
              </Form.Item>
            </div>
            <div className="form-pair">
              <Form.Item
                name="date"
                label={t("日期", "Date")}
                getValueProps={(value) => ({
                  value: value ? dayjs(value) : null,
                })}
                normalize={(value) => (value ? value.format("YYYY-MM-DD") : "")}
              >
                <DatePicker format="YYYY-MM-DD" style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item
                name="engineer"
                label={t("执行工程师", "Executing engineer")}
              >
                <Input />
              </Form.Item>
            </div>
            <Form.Item
              name="battery"
              label={t("高压电池配置", "HV battery configuration")}
            >
              <Input />
            </Form.Item>
            <Form.Item name="comment" label="Comment">
              <Input.TextArea autoSize={{ minRows: 4, maxRows: 8 }} />
            </Form.Item>
            <div className="form-note">
              <CloudUploadOutlined aria-hidden="true" />
              <span>
                {t(
                  "保存后可上传数据文件，也可以稍后补充。",
                  "Upload data after saving, or add it later.",
                )}
              </span>
            </div>
          </Form>
        ) : (
          activeRecord && (
            <>
              <div className="record-summary">
                <div>
                  <span className="vehicle-pill">{activeRecord.vehicle}</span>
                  <Status value={activeRecord.validity} />
                </div>
                <Button onClick={editRecord}>
                  {t("编辑信息", "Edit information")}
                </Button>
              </div>
              <Segmented
                block
                value={drawerTab}
                onChange={setDrawerTab}
                options={[
                  {
                    label: t("记录与附件", "Record & files"),
                    value: "details",
                  },
                  { label: t("修改历史", "History"), value: "history" },
                ]}
              />
              {drawerTab === "history" ? (
                <div className="history-list">
                  {events
                    .filter((event) => event.recordId === activeRecord.id)
                    .map((event) => (
                      <div className="history-item" key={event.id}>
                        <span className={`event-icon event-${event.type}`}>
                          <HistoryOutlined aria-hidden="true" />
                        </span>
                        <div>
                          <strong>{t(...eventNames[event.type])}</strong>
                          <p>
                            {event.actor} · {event.date} {event.time}
                          </p>
                          {event.changes?.map((change) => (
                            <div className="change-values" key={change.field}>
                              <strong>{t(...fieldNames[change.field])}</strong>
                              <span>
                                {t("修改前", "Before")}　{change.before}
                              </span>
                              <span>
                                {t("修改后", "After")}　{change.after}
                              </span>
                            </div>
                          ))}
                          {event.before && (
                            <div className="change-values">
                              <span>
                                {t("修改前", "Before")}　{event.before}
                              </span>
                              <span>
                                {t("修改后", "After")}　{event.after}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <>
                  <Descriptions
                    className="record-fields"
                    column={2}
                    colon={false}
                    items={[
                      {
                        key: "date",
                        label: t("日期", "Date"),
                        children: activeRecord.date || "—",
                      },
                      {
                        key: "engineer",
                        label: t("工程师", "Engineer"),
                        children: activeRecord.engineer || "—",
                      },
                      {
                        key: "battery",
                        label: t("电池配置", "Battery"),
                        children: activeRecord.battery || "—",
                        span: 2,
                      },
                      {
                        key: "submitter",
                        label: t("提交人", "Submitted by"),
                        children: activeRecord.submittedBy,
                      },
                      {
                        key: "comment",
                        label: "Comment",
                        children: activeRecord.comment || "—",
                        span: 2,
                      },
                    ]}
                  />
                  <section className="validity-section">
                    <div className="section-header">
                      <h3>{t("数据有效性", "Data validity")}</h3>
                      {activeRecord.submittedBy !== currentMember && (
                        <small>
                          {t(
                            "仅提交人可修改",
                            "Only the submitter can change this",
                          )}
                        </small>
                      )}
                    </div>
                    <Segmented
                      disabled={activeRecord.submittedBy !== currentMember}
                      value={activeRecord.validity}
                      onChange={judge}
                      options={Object.keys(statusNames).map((value) => ({
                        value,
                        label: <Status value={value} />,
                      }))}
                    />
                  </section>
                  <section className="attachments">
                    <div className="section-header">
                      <h3>
                        {t("原始数据", "Original data")}
                        <span className="quiet-count">
                          {
                            files.filter(
                              (file) => file.recordId === activeRecord.id,
                            ).length
                          }
                        </span>
                      </h3>
                      <Upload
                        showUploadList={false}
                        multiple
                        beforeUpload={(file) => addFile(file, activeRecord.id)}
                      >
                        <Button
                          icon={<CloudUploadOutlined aria-hidden="true" />}
                        >
                          {t("补充文件", "Add files")}
                        </Button>
                      </Upload>
                    </div>
                    {files
                      .filter((file) => file.recordId === activeRecord.id)
                      .map((file) => (
                        <div className="attachment-row" key={file.id}>
                          <span className="file-type">
                            <FileOutlined aria-hidden="true" />
                          </span>
                          <div>
                            <strong>{file.name}</strong>
                            <small>
                              {file.size} · {file.owner}
                            </small>
                          </div>
                          <Button type="text" onClick={explainDownload}>
                            {t("下载", "Download")}
                          </Button>
                        </div>
                      ))}
                    {!files.some(
                      (file) => file.recordId === activeRecord.id,
                    ) && (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={t(
                          "还没有附件，可以稍后补充",
                          "No files yet. Add them when ready.",
                        )}
                      />
                    )}
                    <Button
                      type="link"
                      className="open-folder-link"
                      icon={<FolderOpenOutlined aria-hidden="true" />}
                      onClick={() => {
                        setActiveFolder(null);
                        setSection("files");
                        setSearching(false);
                        closeDrawer();
                      }}
                    >
                      {t("在项目文件中查看", "View in project files")}
                    </Button>
                  </section>
                </>
              )}
            </>
          )
        )}
      </Drawer>
      <Modal
        open={Boolean(nameAction)}
        title={
          nameAction?.kind === "project"
            ? t("新建项目", "New project")
            : nameAction?.kind === "folder"
              ? t("新建文件夹", "New folder")
              : nameAction?.kind === "move"
                ? t("移动文件", "Move file")
                : t("重命名文件夹", "Rename folder")
        }
        okText={t("保存", "Save")}
        cancelText={t("取消", "Cancel")}
        onCancel={() => setNameAction(null)}
        onOk={() => nameForm.submit()}
        destroyOnHidden
      >
        <Form form={nameForm} layout="vertical" onFinish={submitName}>
          {nameAction?.kind === "move" ? (
            <Form.Item
              name="folderId"
              label={t("目标文件夹", "Destination folder")}
            >
              <Select
                allowClear
                placeholder={t("项目根目录", "Project root")}
                options={projectFolders.map((folder) => ({
                  value: folder.id,
                  label: folderTrail(folder.id)
                    .map((item) => item.name)
                    .join(" / "),
                }))}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="name"
              label={t("名称", "Name")}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: t("请填写名称", "Enter a name"),
                },
              ]}
            >
              <Input
                autoFocus
                maxLength={80}
                onPressEnter={() => nameForm.submit()}
              />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Prototype />);
