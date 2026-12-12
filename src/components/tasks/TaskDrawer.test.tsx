import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FocusSessionRecord } from "../../types/focusSession";
import type { ProjectRecord } from "../../types/project";
import type { TaskRecord } from "../../types/task";
import { addLocalDays, toLocalDateKey } from "../../utils/taskQueries";
import { TaskDrawer } from "./TaskDrawer";

const today = toLocalDateKey(new Date());
const task: TaskRecord = {
  version: 1,
  id: "task-1",
  title: "数学の復習",
  status: "open",
  bucket: "inbox",
  projectId: "project-1",
  parentTaskId: null,
  note: "公式を確認する",
  dueDate: today,
  reminderAt: null,
  repeatRule: null,
  repeatSeriesId: null,
  estimatedPomodoros: 2,
  order: 0,
  createdAt: 1,
  updatedAt: 1,
  completedAt: null
};

const project: ProjectRecord = {
  version: 1,
  id: "project-1",
  name: "勉強",
  color: "#3f6fab",
  order: 0,
  archivedAt: null,
  createdAt: 1,
  updatedAt: 1
};

const session: FocusSessionRecord = {
  version: 2,
  id: "session-1",
  taskId: task.id,
  taskTitleSnapshot: task.title,
  projectIdSnapshot: project.id,
  projectNameSnapshot: project.name,
  program: "pomodoro",
  mode: "work",
  result: "completed",
  startedAt: 1,
  endedAt: new Date(`${today}T09:00:00`).getTime(),
  plannedDurationMs: 25 * 60_000,
  focusedDurationMs: 25 * 60_000,
  pauseIntervals: []
};

function renderDrawer(overrides: Partial<React.ComponentProps<typeof TaskDrawer>> = {}) {
  const props: React.ComponentProps<typeof TaskDrawer> = {
    open: true,
    tasks: [task],
    projects: [project],
    sessions: [],
    loading: false,
    storageAvailable: true,
    canUndo: false,
    timerStatus: "idle",
    activeTaskId: null,
    workMinutes: 25,
    notificationPermission: "unsupported",
    onClose: vi.fn(),
    onAddTask: vi.fn().mockResolvedValue("task-created"),
    onUpdateTask: vi.fn().mockResolvedValue(true),
    onUpdateSession: vi.fn().mockResolvedValue(true),
    onToggleTask: vi.fn().mockResolvedValue(true),
    onArchiveTask: vi.fn().mockResolvedValue(true),
    onRestoreTask: vi.fn().mockResolvedValue(true),
    onDeleteTask: vi.fn().mockResolvedValue(true),
    onMoveTask: vi.fn().mockResolvedValue(true),
    onAddProject: vi.fn().mockResolvedValue(true),
    onUpdateProjectColor: vi.fn().mockResolvedValue(true),
    onArchiveProject: vi.fn().mockResolvedValue(true),
    onDeleteProject: vi.fn().mockResolvedValue(true),
    onUndo: vi.fn().mockResolvedValue(true),
    onStartTask: vi.fn(),
    onRequestNotification: vi.fn().mockResolvedValue(false),
    onImportBackup: vi.fn().mockResolvedValue(true),
    ...overrides
  };
  const rendered = render(<TaskDrawer {...props} />);
  return Object.assign({ ...props }, {
    rerender: (updates: Partial<React.ComponentProps<typeof TaskDrawer>>) => rendered.rerender(<TaskDrawer {...props} {...updates} />)
  });
}

function openQuickAddSettings() {
  expect(screen.getByRole("region", { name: "設定" })).toBeTruthy();
}

function chooseSelect(container: ReturnType<typeof within>, label: string, option: string) {
  fireEvent.click(container.getByLabelText(label));
  fireEvent.click(container.getByRole("option", { name: option }));
}

function openAdvancedSettings(container: ReturnType<typeof within>) {
  fireEvent.click(container.getByText("詳細設定"));
}

describe("TaskDrawer", () => {
  it("shows today's totals and task-empty guidance without duplicating session history", () => {
    renderDrawer({ tasks: [], sessions: [] });
    const overview = within(screen.getByRole("region", { name: "今日の進捗" }));
    expect(overview.getByText("残り時間")).toBeTruthy();
    expect(overview.getByText("未完了タスク")).toBeTruthy();
    expect(overview.getAllByText("00:00")).toHaveLength(2);
    expect(overview.getAllByText("0")).toHaveLength(2);
    expect(screen.getByText("タスクなし")).toBeTruthy();
    expect(screen.getByText("上の入力欄から今日のタスクを追加できます。")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "今日の記録" })).toBeNull();
    expect(screen.getByLabelText("新しいタスク")).toBeTruthy();
    expect(screen.getByRole("region", { name: "設定" })).toBeTruthy();
  });

  it("calculates today's remaining time, focus time, and completed task count", () => {
    const completedTask: TaskRecord = { ...task, id: "task-completed", title: "今日の完了", status: "completed", completedAt: Date.now() };
    const endedAt = Date.now();
    const todaySession: FocusSessionRecord = { ...session, startedAt: endedAt - 25 * 60_000, endedAt };
    renderDrawer({ tasks: [task, completedTask], sessions: [todaySession] });
    const overview = within(screen.getByRole("region", { name: "今日の進捗" }));
    expect(overview.getByText("残り時間").nextElementSibling?.textContent).toBe("00:25");
    expect(overview.getByText("集中時間").nextElementSibling?.textContent).toBe("00:25");
    expect(overview.getByText("完了タスク").nextElementSibling?.textContent).toBe("1");
    expect(screen.queryByRole("region", { name: "今日の記録" })).toBeNull();
  });

  it("shows totals for the selected list and project instead of reusing today's totals", () => {
    const tomorrowTask: TaskRecord = { ...task, id: "tomorrow", projectId: null, dueDate: addLocalDays(today, 1), estimatedPomodoros: 1 };
    const projectDone: TaskRecord = { ...task, id: "project-done", status: "completed", completedAt: Date.now() };
    const focusSession = { ...session, startedAt: session.endedAt - 25 * 60_000 };
    renderDrawer({ tasks: [task, tomorrowTask, projectDone], sessions: [focusSession] });
    fireEvent.click(screen.getByRole("button", { name: /^明日 / }));
    const tomorrowOverview = within(screen.getByRole("region", { name: "明日の進捗" }));
    expect(tomorrowOverview.getByText("残り時間").nextElementSibling?.textContent).toBe("00:25");
    expect(tomorrowOverview.getByText("集中時間").nextElementSibling?.textContent).toBe("00:00");
    expect(tomorrowOverview.getByText("未完了タスク").nextElementSibling?.textContent).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));
    const projectOverview = within(screen.getByRole("region", { name: "勉強の進捗" }));
    expect(projectOverview.getByText("集中時間").nextElementSibling?.textContent).toBe("00:25");
    expect(projectOverview.getByText("完了タスク").nextElementSibling?.textContent).toBe("1");
    expect(screen.getByLabelText("新しいタスク")).toBeTruthy();
  });

  it("keeps settings below an independently scrolling task list", () => {
    renderDrawer({ sessions: [session] });
    openQuickAddSettings();
    expect(screen.getByRole("heading", { name: "今日", level: 3 })).toBeTruthy();
    expect(screen.getByLabelText("新しいタスク")).toBeTruthy();
    const taskList = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    const settingsHeading = screen.getByRole("heading", { name: "設定" });
    const settings = screen.getByRole("region", { name: "設定" });
    const workspace = settings.closest(".task-workspace--list");
    const scrollArea = workspace?.querySelector(".task-workspace__scroll");
    expect(taskList).toBeTruthy();
    expect(settings.contains(settingsHeading)).toBe(true);
    expect(scrollArea?.contains(taskList)).toBe(true);
    expect(scrollArea?.nextElementSibling).toBe(settings);
    expect(screen.getByLabelText("新しいタスク").compareDocumentPosition(taskList) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("今日の集中ハブ")).toBeNull();
    expect(screen.queryByText("今日の流れ")).toBeNull();
    expect(screen.queryByRole("region", { name: "現在の一覧" })).toBeNull();
  });

  it("shows estimated focus time instead of task counts in navigation", () => {
    renderDrawer();
    expect(screen.getByRole("button", { name: "今日 0h 50m" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "勉強 0h 50m" })).toBeTruthy();
  });

  it("shows remaining project time and no duration for completed tasks", () => {
    renderDrawer({ sessions: [{ ...session, startedAt: session.endedAt - 25 * 60_000 }] });
    const navigation = screen.getByRole("navigation", { name: /^タスク一覧$/ });
    expect(within(navigation).getByRole("button", { name: "勉強 0h 25m" })).toBeTruthy();
    expect(within(navigation).getByRole("button", { name: /^完了済み$/ }).querySelector("strong")).toBeNull();
    fireEvent.click(within(navigation).getByRole("button", { name: "勉強 0h 25m" }));
    expect(screen.getByRole("region", { name: "勉強の進捗" }).textContent).toContain("00:25");
  });

  it("shows a compact focus count and a play action in the task row", () => {
    renderDrawer();
    expect(screen.getByRole("button", { name: /数学の復習/, expanded: false }).textContent).toBe("数学の復習0/2");
    expect(screen.getByLabelText("集中回数 0/2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "数学の復習のタイマーを開始" }).querySelector(".task-row__play-icon")).toBeTruthy();
  });

  it("judges task focus progress by focused time", () => {
    renderDrawer({ sessions: [{ ...session, result: "cancelled", focusedDurationMs: 50 * 60_000 }] });
    expect(screen.getByRole("button", { name: /数学の復習/, expanded: false }).textContent).toBe("数学の復習2/2");
    expect(screen.getByLabelText("集中回数 2/2")).toBeTruthy();
  });

  it("shows calculated focus records in task details", () => {
    renderDrawer({ sessions: [{ ...session, startedAt: session.endedAt - 25 * 60_000 }] });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    expect(screen.getByLabelText("タスクの実績").textContent).toContain("25分");
    expect(screen.getByLabelText("タスクの実績").textContent).toContain("完了セッション1回");
  });

  it("keeps tasks completed today in a collapsible section and restores them from the checkbox", async () => {
    const completedTask: TaskRecord = {
      ...task,
      status: "completed",
      completedAt: Date.now(),
      updatedAt: Date.now()
    };
    const props = renderDrawer({ tasks: [completedTask] });

    expect(screen.getByText("1件のタスク")).toBeTruthy();
    expect(screen.getByText("タスクなし")).toBeTruthy();
    const completedToggle = screen.getByRole("button", { name: "今日の完了済みタスク 1件" });
    expect(completedToggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "数学の復習を未完了に戻す" })).toBeNull();

    fireEvent.click(completedToggle);

    expect(completedToggle.getAttribute("aria-expanded")).toBe("true");
    const restoreButton = screen.getByRole("button", { name: "数学の復習を未完了に戻す" });
    expect(restoreButton.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "数学の復習のタイマーを開始" })).toBeNull();
    fireEvent.click(restoreButton);
    await waitFor(() => expect(props.onToggleTask).toHaveBeenCalledWith(completedTask.id));
  });

  it("keeps task capture concise when switching to a project", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));
    expect(screen.getByRole("heading", { name: "勉強" })).toBeTruthy();
    expect(screen.getByLabelText("新しいタスク").getAttribute("placeholder")).toBe("タスクを追加");
  });

  it("shows completed project tasks even when there are no open tasks", () => {
    const completedTask: TaskRecord = { ...task, status: "completed", completedAt: Date.now() };
    renderDrawer({ tasks: [completedTask] });
    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));
    expect(screen.queryByText("タスクなし")).toBeNull();
    const toggle = screen.getByRole("button", { name: "プロジェクトの完了済みタスク 1件" });
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "数学の復習を未完了に戻す" })).toBeTruthy();
  });

  it("adds projects with the default color", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "プロジェクトを追加" }));
    expect(screen.queryByRole("group", { name: "プロジェクトの色を選択" })).toBeNull();

    fireEvent.change(screen.getByLabelText("新しいプロジェクト名"), { target: { value: "読書" } });
    fireEvent.click(screen.getByRole("button", { name: "プロジェクトを追加" }));
    await waitFor(() => expect(props.onAddProject).toHaveBeenCalledWith("読書", "#0A84FF"));
  });

  it("edits the color from the selected project settings", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "勉強 0h 50m" }));
    expect(screen.queryByRole("button", { name: "プロジェクト設定" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "プロジェクト設定" }));

    const picker = screen.getByRole("region", { name: "勉強の色" });
    const summary = picker.closest("details")?.querySelector("summary");
    expect(summary?.querySelector("output")).toBeNull();
    const red = within(picker).getByRole("button", { name: "推奨テーマ レッド #FF453A" });
    fireEvent.click(red);

    await waitFor(() => expect(props.onUpdateProjectColor).toHaveBeenCalledWith("project-1", "#FF453A"));
  });

  it("keeps project archiving inside the selected project settings", () => {
    renderDrawer();
    expect(screen.queryByRole("button", { name: "プロジェクトをアーカイブ" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "勉強 0h 50m" }));
    expect(screen.queryByRole("button", { name: "プロジェクトをアーカイブ" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "プロジェクト設定" }));
    expect(screen.getByRole("button", { name: "プロジェクトをアーカイブ" })).toBeTruthy();
  });

  it("opens the suggested task in the dedicated editor and returns to the list", async () => {
    const nextTask: TaskRecord = {
      ...task,
      id: "task-2",
      title: "英語の宿題",
      dueDate: addLocalDays(today, 1),
      order: 1,
      updatedAt: 2
    };
    renderDrawer({
      tasks: [task, nextTask],
      resumeContext: {
        label: "セッション完了後のつづき",
        title: "英語の宿題を次の候補として開いています",
        detail: "明日の予定を先に整えてから休憩へ移れます。",
        taskId: nextTask.id,
        actionLabel: "候補を開く"
      }
    });
    await waitFor(() => expect(screen.getByRole("form", { name: "英語の宿題の詳細" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "タスク一覧へ戻る" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "英語の宿題の詳細" })).toBeNull());
    expect(screen.getByRole("heading", { name: "今日", level: 3 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "英語の宿題のタイマーを開始" })).toBeNull();
  });

  it("surfaces the active focus context at the top of the drawer", async () => {
    renderDrawer({ timerStatus: "running", activeTaskId: task.id });
    expect(screen.queryByRole("region", { name: "一覧へ戻ったあとの案内" })).toBeNull();
    expect(screen.getByRole("button", { name: "タイマーへ戻る" }).querySelector(".task-row__timer-icon")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    await waitFor(() => expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "数学の復習の詳細からタイマーへ戻る" })).toBeTruthy();
  });


  it("switches between list selection and tasks on compact screens", () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(max-width: 820px)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
      }))
    });

    try {
      renderDrawer();
      expect(screen.queryByRole("button", { name: /^表示先 今日/ })).toBeNull();
      expect(screen.queryByRole("heading", { name: "表示先を選ぶ" })).toBeNull();
      expect(screen.queryByText("リストまたはプロジェクトを選択してください。")).toBeNull();
      expect(screen.queryByText("リストを選択")).toBeNull();
      expect(document.querySelector(".task-drawer__body")?.classList.contains("is-navigation-open")).toBe(true);
      fireEvent.click(screen.getByRole("button", { name: /^明日 / }));

      expect(document.querySelector(".task-drawer__body")?.classList.contains("is-navigation-open")).toBe(false);
      expect(screen.getByRole("heading", { name: "明日" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "一覧を開く" }));

      expect(document.querySelector(".task-drawer__body")?.classList.contains("is-navigation-open")).toBe(true);
      expect(screen.queryByRole("heading", { name: "表示先を選ぶ" })).toBeNull();
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: originalMatchMedia
      });
    }
  });

  it("exposes a skip link for keyboard users and opens task details from the list", async () => {
    renderDrawer();
    expect(screen.getByRole("link", { name: "現在の一覧へ移動" }).getAttribute("href")).toBe("#task-workspace-main");
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    await waitFor(() => expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy());
  });

  it("opens the active task in the dedicated editor while the timer is running", async () => {
    renderDrawer({ timerStatus: "running", activeTaskId: task.id });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習 集中回数/ }));

    await waitFor(() => expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy());
  });

  it("keeps today tasks in one list regardless of project", () => {
    const workProject: ProjectRecord = {
      ...project,
      id: "project-2",
      name: "仕事",
      color: "#347b70",
      order: 1,
      createdAt: 2,
      updatedAt: 2
    };
    renderDrawer({
      projects: [project, workProject],
      tasks: [
        task,
        { ...task, id: "task-2", title: "買い物メモ", projectId: null, estimatedPomodoros: 1, order: 1, updatedAt: 2 },
        { ...task, id: "task-3", title: "資料整理", projectId: workProject.id, estimatedPomodoros: 3, order: 2, updatedAt: 3 }
      ]
    });
    const list = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    expect(within(list).getAllByRole("article")).toHaveLength(3);
    expect(screen.queryByRole("heading", { name: "勉強" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "仕事" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "プロジェクトなし" })).toBeNull();
    expect(within(list).getByRole("region", { name: "今日" })).toBeTruthy();
  });

  it("keeps overdue task cards compact while retaining their details", () => {
    const overdueTask: TaskRecord = {
      ...task,
      id: "task-2",
      title: "英語の宿題",
      dueDate: addLocalDays(today, -1),
      order: 1,
      updatedAt: 2
    };

    renderDrawer({
      tasks: [task, overdueTask]
    });

    expect(screen.getByRole("button", { name: /英語の宿題/, expanded: false }).textContent).toBe("英語の宿題0/2");
    fireEvent.click(screen.getByRole("button", { name: /英語の宿題/, expanded: false }));
    expect(screen.getByRole("form", { name: "英語の宿題の詳細" })).toBeTruthy();
  });

  it("adds a task to today's list with a single title", async () => {
    const props = renderDrawer();
    const titleInput = screen.getByLabelText("新しいタスク");
    const addButton = screen.getByRole("button", { name: "タスクを追加" });
    expect(titleInput.nextElementSibling).toBe(addButton);
    expect(addButton.querySelector("svg")).toBeTruthy();
    fireEvent.change(titleInput, { target: { value: "英単語を覚える" } });
    fireEvent.click(addButton);
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "英単語を覚える", dueDate: today })));
  });

  it("submits the quick-add form with Enter and keeps composition confirmation from submitting", async () => {
    const props = renderDrawer();
    const input = screen.getByLabelText("新しいタスク");
    const form = input.closest("form") as HTMLFormElement;
    expect(input.getAttribute("enterkeyhint")).toBe("send");

    fireEvent.change(input, { target: { value: "英単語を覚える" } });
    fireEvent.compositionStart(input);
    fireEvent.submit(form);
    expect(props.onAddTask).not.toHaveBeenCalled();

    fireEvent.compositionEnd(input);
    const compositionEnter = createEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    fireEvent(input, compositionEnter);
    expect(compositionEnter.defaultPrevented).toBe(true);
    fireEvent.submit(form);
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "英単語を覚える" })));
  });

  it("ignores whitespace-only task names", async () => {
    const props = renderDrawer();
    const input = screen.getByLabelText("新しいタスク");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    await Promise.resolve();
    expect(props.onAddTask).not.toHaveBeenCalled();
  });

  it("prevents duplicate quick-add saves and preserves the draft when saving fails", async () => {
    let resolveFirst: (id: string | null) => void = () => undefined;
    const firstSave = new Promise<string | null>((resolve) => { resolveFirst = resolve; });
    const onAddTask = vi.fn().mockReturnValueOnce(firstSave).mockResolvedValueOnce("task-retried");
    renderDrawer({ onAddTask });
    const input = screen.getByLabelText("新しいタスク");
    const form = input.closest("form") as HTMLFormElement;
    fireEvent.change(input, { target: { value: "保存を再試行する" } });

    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(onAddTask).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "タスクを追加中" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "タグを設定" }).matches(":disabled")).toBe(true);

    resolveFirst(null);
    await waitFor(() => expect((screen.getByLabelText("新しいタスク") as HTMLInputElement).value).toBe("保存を再試行する"));
    expect(screen.getByRole("button", { name: "タスクを追加" }).hasAttribute("disabled")).toBe(false);

    fireEvent.submit(form);
    await waitFor(() => expect(onAddTask).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByLabelText("新しいタスク") as HTMLInputElement).value).toBe(""));
  });

  it("omits quick capture from the completed view while keeping it in regular views", () => {
    const completedTask: TaskRecord = {
      ...task,
      id: "task-completed",
      title: "復習済み",
      status: "completed",
      completedAt: Date.now(),
      updatedAt: 2
    };
    renderDrawer({ tasks: [task, completedTask] });

    expect(document.querySelector(".task-quick-add")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^完了済み$/ }));

    expect(screen.getByRole("heading", { name: "完了済み" })).toBeTruthy();
    expect(document.querySelector(".task-quick-add")).toBeNull();
  });

  it("keeps the newly added task in the list and returns focus to quick capture", async () => {
    const createdTask: TaskRecord = {
      ...task,
      id: "task-created",
      title: "英単語を覚える",
      order: 1,
      updatedAt: 2
    };
    const onAddTask = vi.fn().mockResolvedValue(createdTask.id);
    const { rerender } = render(
      <TaskDrawer
        open
        tasks={[task]}
        projects={[project]}
        sessions={[]}
        loading={false}
        storageAvailable={true}
        canUndo={false}
        timerStatus="idle"
        activeTaskId={null}
        workMinutes={25}
        notificationPermission="unsupported"
        onClose={vi.fn()}
        onAddTask={onAddTask}
        onUpdateTask={vi.fn().mockResolvedValue(true)}
        onUpdateSession={vi.fn().mockResolvedValue(true)}
        onToggleTask={vi.fn().mockResolvedValue(true)}
        onArchiveTask={vi.fn().mockResolvedValue(true)}
        onRestoreTask={vi.fn().mockResolvedValue(true)}
        onDeleteTask={vi.fn().mockResolvedValue(true)}
        onMoveTask={vi.fn().mockResolvedValue(true)}
        onAddProject={vi.fn().mockResolvedValue(true)}
        onArchiveProject={vi.fn().mockResolvedValue(true)}
        onDeleteProject={vi.fn().mockResolvedValue(true)}
        onUndo={vi.fn().mockResolvedValue(true)}
        onStartTask={vi.fn()}
        onRequestNotification={vi.fn().mockResolvedValue(false)}
        onImportBackup={vi.fn().mockResolvedValue(true)}
      />
    );

    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: createdTask.title } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: createdTask.title })));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("新しいタスク")));

    rerender(
      <TaskDrawer
        open
        tasks={[task, createdTask]}
        projects={[project]}
        sessions={[]}
        loading={false}
        storageAvailable={true}
        canUndo={false}
        timerStatus="idle"
        activeTaskId={null}
        workMinutes={25}
        notificationPermission="unsupported"
        onClose={vi.fn()}
        onAddTask={onAddTask}
        onUpdateTask={vi.fn().mockResolvedValue(true)}
        onUpdateSession={vi.fn().mockResolvedValue(true)}
        onToggleTask={vi.fn().mockResolvedValue(true)}
        onArchiveTask={vi.fn().mockResolvedValue(true)}
        onRestoreTask={vi.fn().mockResolvedValue(true)}
        onDeleteTask={vi.fn().mockResolvedValue(true)}
        onMoveTask={vi.fn().mockResolvedValue(true)}
        onAddProject={vi.fn().mockResolvedValue(true)}
        onArchiveProject={vi.fn().mockResolvedValue(true)}
        onDeleteProject={vi.fn().mockResolvedValue(true)}
        onUndo={vi.fn().mockResolvedValue(true)}
        onStartTask={vi.fn()}
        onRequestNotification={vi.fn().mockResolvedValue(false)}
        onImportBackup={vi.fn().mockResolvedValue(true)}
      />
    );

    await waitFor(() => expect(screen.queryByRole("form", { name: `${createdTask.title}の詳細` })).toBeNull());
  });

  it("sets today on the first due-date tap and opens the calendar on the second", async () => {
    const props = renderDrawer();
    openQuickAddSettings();
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "理科の暗記" } });
    expect(screen.queryByRole("dialog", { name: "期限を設定" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "期限を今日に設定" }));
    expect(screen.queryByRole("dialog", { name: "期限を設定" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`期限 ${today}`) }));
    const calendar = screen.getByRole("dialog", { name: "期限を設定" });
    fireEvent.click(within(calendar).getByRole("button", { name: "明日" }));
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "理科の暗記", dueDate: addLocalDays(today, 1) })));
  });

  it("adds a task with a planned pomodoro count", async () => {
    const props = renderDrawer();
    openQuickAddSettings();
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "理科の暗記" } });
    fireEvent.click(screen.getByRole("button", { name: "2回" }));
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "理科の暗記", estimatedPomodoros: 2 })));
  });

  it("opens the planned pomodoro dial and selects a count", () => {
    renderDrawer();
    openQuickAddSettings();
    fireEvent.click(screen.getByRole("button", { name: "5回以上を設定" }));
    const dial = screen.getByRole("listbox", { name: "予定ポモドーロの回数" });
    expect(within(dial).getByRole("option", { name: "5" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.scroll(dial, { target: { scrollLeft: 11 * 48 } });
    expect(within(dial).getByRole("option", { name: "12" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "予定ポモドーロのプリセットへ戻る" }));
    expect(screen.getByRole("button", { name: "2回" })).toBeTruthy();
  });

  it("adds the selected priority and project from the bottom toolbar", async () => {
    const props = renderDrawer();
    openQuickAddSettings();
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "重要な課題" } });
    fireEvent.click(screen.getByRole("button", { name: "優先度 なし" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "優先度を設定" })).getByRole("button", { name: "高" }));
    fireEvent.click(screen.getByRole("button", { name: "プロジェクトを設定" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "プロジェクトを設定" })).getByRole("button", { name: "勉強" }));
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ priority: "high", projectId: project.id })));
  });

  it("creates and saves tags from the bottom toolbar", async () => {
    const props = renderDrawer();
    openQuickAddSettings();
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "タグ付き課題" } });
    fireEvent.click(screen.getByRole("button", { name: "タグを設定" }));
    const tagDialog = screen.getByRole("dialog", { name: "タグを設定" });
    fireEvent.change(within(tagDialog).getByLabelText("新しいタグ名"), { target: { value: "試験" } });
    fireEvent.click(within(tagDialog).getByRole("button", { name: "タグを追加" }));
    expect(within(tagDialog).getByRole("button", { name: "#試験" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ tags: ["試験"] })));
  });

  it("shows today and overdue work in the date group", () => {
    const overdueTask = { ...task, id: "task-overdue", title: "期限切れタスク", dueDate: addLocalDays(today, -1), order: 2 };
    renderDrawer({ tasks: [overdueTask, task] });

    const todayList = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    expect(within(todayList).getByRole("region", { name: "期限切れ" })).toBeTruthy();
    expect(within(todayList).getByText("期限切れタスク")).toBeTruthy();
    expect(within(todayList).getByRole("region", { name: "今日" }).compareDocumentPosition(within(todayList).getByRole("region", { name: "期限切れ" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(todayList).queryByRole("heading", { name: "今日" })).toBeNull();
  });

  it("shows undated tasks in someday instead of today", () => {
    const unfilteredTodayTask: TaskRecord = {
      ...task,
      id: "task-today-unfiltered",
      title: "予定のない今日タスク",
      bucket: "inbox",
      dueDate: null,
      estimatedPomodoros: 0,
      order: 1,
      updatedAt: 2
    };
    const completedTodayTask: TaskRecord = {
      ...task,
      id: "task-today-completed",
      title: "今日完了したタスク",
      status: "completed",
      bucket: "inbox",
      estimatedPomodoros: 0,
      completedAt: new Date(`${today}T12:00:00`).getTime(),
      order: 2,
      updatedAt: 3
    };
    renderDrawer({ tasks: [task, unfilteredTodayTask, completedTodayTask] });

    const todayList = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    expect(within(todayList).getByText("数学の復習")).toBeTruthy();
    expect(within(todayList).queryByText("予定のない今日タスク")).toBeNull();
    expect(screen.getByText("未完了タスク").parentElement?.textContent).toContain("1");

    fireEvent.click(within(todayList).getByRole("button", { name: "今日の完了済みタスク 1件" }));
    expect(within(todayList).getByText("今日完了したタスク")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^いつか/ }));
    expect(screen.getByText("予定のない今日タスク")).toBeTruthy();
  });

  it("opens task details from the task list", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "タスク詳細" })).toBeTruthy();
  });

  it("shows a subtask in the list with its parent label and an independent focus count", () => {
    const child = { ...task, id: "task-child", title: "例題を解く", parentTaskId: task.id, estimatedPomodoros: 3, order: 1 };
    renderDrawer({ tasks: [task, child], sessions: [session] });
    const list = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    const parentRow = within(list).getByRole("button", { name: /数学の復習 集中回数/ });
    const childRow = within(list).getByRole("button", { name: /例題を解く 集中回数/ });
    expect(within(parentRow).getByLabelText("集中回数 1/2")).toBeTruthy();
    expect(within(childRow).getByLabelText("集中回数 0/3")).toBeTruthy();
    expect(childRow.textContent).toContain("親タスク：数学の復習");
  });

  it("preserves the selected task when returning from the settings panel", () => {
    const onOpenSettings = vi.fn();
    const props = renderDrawer({ onOpenSettings });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: "設定を開く" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    props.rerender({ open: false });
    expect(screen.queryByRole("dialog", { name: "タスク" })).toBeNull();
    props.rerender({ open: true });
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();
  });

  it("returns to the list that opened task details after autosaving a project and due-date change", async () => {
    const workProject: ProjectRecord = { ...project, id: "project-2", name: "仕事", order: 1 };
    const props = renderDrawer({ projects: [project, workProject] });
    const todayList = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    fireEvent.click(within(todayList).getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));

    fireEvent.click(details.getByRole("button", { name: "明日" }));
    chooseSelect(details, "プロジェクト", "仕事");
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ dueDate: addLocalDays(today, 1), projectId: workProject.id })), { timeout: 2000 });
    props.rerender({ tasks: [{ ...task, dueDate: addLocalDays(today, 1), projectId: workProject.id, updatedAt: 2 }] });
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();
    fireEvent.click(details.getByRole("button", { name: "タスク一覧へ戻る" }));

    await waitFor(() => expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull());
    expect(screen.getByRole("heading", { name: "今日", level: 3 })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "仕事", level: 3 })).toBeNull();
  });

  it("returns to a project page after removing the open task from that project", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "勉強 0h 50m" }));
    const projectList = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    fireEvent.click(within(projectList).getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));

    chooseSelect(details, "プロジェクト", "なし");
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ projectId: null })), { timeout: 2000 });
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();
    fireEvent.click(details.getByRole("button", { name: "タスク一覧へ戻る" }));

    await waitFor(() => expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull());
    expect(screen.getByRole("heading", { name: "勉強", level: 3 })).toBeTruthy();
  });

  it.each([
    { list: "明日", task: { ...task, dueDate: addLocalDays(today, 1) } },
    { list: "今後", task: { ...task, dueDate: addLocalDays(today, 3) } },
    { list: "いつか", task: { ...task, dueDate: null, bucket: "someday" as const } },
    { list: "完了済み", task: { ...task, dueDate: null, status: "completed" as const, completedAt: Date.now() } }
  ])("returns to the $list list after opening task details", async ({ list, task: routeTask }) => {
    renderDrawer({ tasks: [routeTask] });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${list}(?:\\s|$)`) }));
    const listRegion = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    fireEvent.click(within(listRegion).getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: "タスク一覧へ戻る" }));

    await waitFor(() => expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull());
    expect(screen.getByRole("heading", { name: list, level: 3 })).toBeTruthy();
  });

  it("shows only the essential task settings until details are requested", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));

    expect(details.getByLabelText("タスク名")).toBeTruthy();
    expect(details.getByRole("group", { name: "タスクの期限をすばやく設定" })).toBeTruthy();
    expect(details.getByRole("group", { name: "集中回数をすばやく設定" })).toBeTruthy();
    expect(details.getByLabelText("プロジェクト")).toBeTruthy();
    expect(details.getByRole("button", { name: "数学の復習を詳細から開始" })).toBeTruthy();
    expect((details.getByText("詳細設定").closest("details") as HTMLDetailsElement).open).toBe(false);
  });

  it("keeps archive compact and offers permanent deletion in task details", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);

    const archiveButton = details.getByRole("button", { name: "アーカイブ" });
    expect(archiveButton.className).toContain("task-editor__archive-button");
    fireEvent.click(details.getByRole("button", { name: "削除" }));
    expect(screen.getByRole("dialog", { name: "タスクを完全に削除しますか？" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "削除する" }));
    await waitFor(() => expect(props.onDeleteTask).toHaveBeenCalledWith(task.id));
  });

  it("opens a one-occurrence delete confirmation when a repeating task is swiped left", async () => {
    const props = renderDrawer({ tasks: [{ ...task, repeatRule: null, repeatSeriesId: "series-1" }] });
    const row = screen.getByRole("article");
    fireEvent.touchStart(row, { touches: [{ clientX: 220, clientY: 20 }] });
    fireEvent.touchMove(row, { touches: [{ clientX: 140, clientY: 22 }] });
    fireEvent.touchEnd(row, { changedTouches: [{ clientX: 140, clientY: 22 }] });

    expect(screen.getByRole("dialog", { name: "このタスクだけを削除しますか？" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "削除する" }));
    await waitFor(() => expect(props.onDeleteTask).toHaveBeenCalledWith(task.id));
  });

  it("opens a due-date editor on a right touch swipe and saves the selected date", async () => {
    const props = renderDrawer();
    const row = screen.getByRole("article");
    fireEvent.touchStart(row, { touches: [{ clientX: 100, clientY: 20 }] });
    fireEvent.touchMove(row, { touches: [{ clientX: 180, clientY: 22 }] });
    fireEvent.touchEnd(row, { changedTouches: [{ clientX: 180, clientY: 22 }] });

    const dialog = screen.getByRole("dialog", { name: "期限を変更" });
    expect(within(dialog).getByText(task.title)).toBeTruthy();
    fireEvent.click(within(within(dialog).getByRole("dialog", { name: "期限を選択" })).getByRole("button", { name: "明日" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, { dueDate: addLocalDays(today, 1), bucket: "inbox" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "期限を変更" })).toBeNull());
    expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull();
  });

  it("keeps the chosen due date available for retry when saving fails", async () => {
    const props = renderDrawer({ onUpdateTask: vi.fn().mockResolvedValue(false) });
    const row = screen.getByRole("article");
    fireEvent.touchStart(row, { touches: [{ clientX: 100, clientY: 20 }] });
    fireEvent.touchMove(row, { touches: [{ clientX: 180, clientY: 20 }] });
    fireEvent.touchEnd(row, { changedTouches: [{ clientX: 180, clientY: 20 }] });

    const dialog = screen.getByRole("dialog", { name: "期限を変更" });
    fireEvent.click(within(dialog).getByRole("button", { name: "なし" }));
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("保存できませんでした"));
    expect(within(dialog).getByRole("button", { name: "再試行" })).toBeTruthy();
    expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, { dueDate: null, bucket: "inbox" });
  });

  it("does not treat vertical touch scrolling or short horizontal movement as a swipe", () => {
    renderDrawer();
    const row = screen.getByRole("article");
    fireEvent.touchStart(row, { touches: [{ clientX: 100, clientY: 20 }] });
    fireEvent.touchMove(row, { touches: [{ clientX: 102, clientY: 60 }] });
    fireEvent.touchEnd(row, { changedTouches: [{ clientX: 102, clientY: 60 }] });
    fireEvent.touchStart(row, { touches: [{ clientX: 100, clientY: 20 }] });
    fireEvent.touchMove(row, { touches: [{ clientX: 120, clientY: 21 }] });
    fireEvent.touchEnd(row, { changedTouches: [{ clientX: 120, clientY: 21 }] });
    expect(screen.queryByRole("dialog", { name: "期限を変更" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "タスクを完全に削除しますか？" })).toBeNull();
    expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull();
  });

  it("uses tomorrow as the quick-add default in the tomorrow view", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^明日 `) }));
    openQuickAddSettings();
    expect(screen.getByRole("button", { name: "期限を明日に設定" })).toBeTruthy();
    const input = screen.getByLabelText("新しいタスク");
    fireEvent.change(input, { target: { value: "明日の復習" } });
    fireEvent.click(screen.getByRole("button", { name: "プロジェクトを設定" }));
    expect((screen.getByLabelText("新しいタスク") as HTMLInputElement).value).toBe("明日の復習");
    fireEvent.click(within(screen.getByRole("dialog", { name: "プロジェクトを設定" })).getByRole("button", { name: "勉強" }));
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "明日の復習", dueDate: addLocalDays(today, 1), projectId: project.id })));
  });

  it("does not assign an implicit deadline when quick-adding from a project list", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));

    expect(screen.getByLabelText("新しいタスク")).toBeTruthy();
    openQuickAddSettings();
    expect(screen.getByRole("button", { name: "プロジェクトを設定" }).textContent).toContain("勉強");
    expect(screen.getByRole("button", { name: "期限を今日に設定" }).textContent).toContain("なし");
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "勉強の復習" } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));

    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "勉強の復習", dueDate: null, projectId: project.id })));
  });

  it("keeps project quick-add deadlines empty after returning from the tomorrow view", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^明日 `) }));
    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));
    openQuickAddSettings();
    const dueDateButton = screen.getByRole("button", { name: "期限を今日に設定" });
    expect(dueDateButton.textContent).toContain("なし");
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "プロジェクトの作業" } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));

    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "プロジェクトの作業", dueDate: null, projectId: project.id })));
    fireEvent.click(screen.getByRole("button", { name: "期限を今日に設定" }));
    expect(screen.getByRole("button", { name: `期限 ${today}。もう一度押して変更` }).textContent).toContain("今日");
  });

  it("keeps someday bucket for picker-added tasks but uses inbox from a project list", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /^いつか / }));
    openQuickAddSettings();
    fireEvent.click(screen.getByRole("button", { name: "プロジェクトを設定" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "プロジェクトを設定" })).getByRole("button", { name: "勉強" }));
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "いつかのプロジェクト作業" } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenLastCalledWith(expect.objectContaining({ title: "いつかのプロジェクト作業", bucket: "someday", dueDate: null, projectId: project.id })));

    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "期限なしのプロジェクト作業" } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenLastCalledWith(expect.objectContaining({ title: "期限なしのプロジェクト作業", bucket: "inbox", dueDate: null, projectId: project.id })));

    props.rerender({ tasks: [task, { ...task, id: "task-undated-project", title: "期限なしのプロジェクト作業", bucket: "inbox", dueDate: null }] });
    fireEvent.click(screen.getByRole("button", { name: /^今日 / }));
    expect(screen.queryByText("期限なしのプロジェクト作業")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^いつか / }));
    expect(screen.getByText("期限なしのプロジェクト作業")).toBeTruthy();
  });

  it("saves an explicitly chosen project deadline and clears it for the next task", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /^勉強 / }));
    openQuickAddSettings();
    fireEvent.click(screen.getByRole("button", { name: "期限を今日に設定" }));
    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "今日の作業" } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "今日の作業", dueDate: today, projectId: project.id })));

    fireEvent.change(screen.getByLabelText("新しいタスク"), { target: { value: "期限なしの作業" } });
    fireEvent.click(screen.getByRole("button", { name: "タスクを追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenLastCalledWith(expect.objectContaining({ title: "期限なしの作業", dueDate: null, projectId: project.id })));
  });

  it("hides an empty archive view", () => {
    renderDrawer();
    expect(screen.queryByRole("button", { name: /^保管済み/ })).toBeNull();
  });

  it("keeps archived tasks restorable from the secondary view", async () => {
    const archivedTask = { ...task, id: "task-archived", title: "保管した数学", status: "archived" as const };
    const props = renderDrawer({ tasks: [archivedTask] });
    fireEvent.click(screen.getByRole("button", { name: /^保管済み/ }));
    expect(screen.getByText("保管した数学")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "保管した数学を復元" }));
    await waitFor(() => expect(props.onRestoreTask).toHaveBeenCalledWith(archivedTask.id));
  });

  it("offers separate actions for deleting one repeating task or stopping its recurrence", async () => {
    const onDeleteRecurring = vi.fn().mockResolvedValue(true);
    renderDrawer({
      tasks: [{ ...task, repeatRule: { type: "daily", interval: 1 } }],
      onDeleteRecurring
    });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    expect(details.getByRole("button", { name: "このタスクを削除" })).toBeTruthy();
    fireEvent.click(details.getByRole("button", { name: "繰り返しを削除" }));
    expect(screen.getByRole("dialog", { name: "繰り返しを削除しますか？" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "削除する" }));
    await waitFor(() => expect(onDeleteRecurring).toHaveBeenCalledWith(task.id));
  });

  it("saves edited task settings before starting the timer", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "数学Iの復習" } });
    fireEvent.click(screen.getByRole("button", { name: "数学の復習を詳細から開始" }));

    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ title: "数学Iの復習" })));
    expect(props.onStartTask).toHaveBeenCalledWith(task.id);
    expect(vi.mocked(props.onUpdateTask).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(props.onStartTask).mock.invocationCallOrder[0]);
  });

  it("autosaves detail edits before leaving the editor", async () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "変更中" } });

    fireEvent.click(screen.getByRole("button", { name: "タスク一覧へ戻る" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull());
  });

  it("shows a recoverable error and retries a failed autosave without editing again", async () => {
    const onUpdateTask = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const props = renderDrawer({ onUpdateTask });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "再試行する変更 " } });

    await waitFor(() => expect(screen.getByText("保存できませんでした")).toBeTruthy());
    expect(onUpdateTask).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "再試行" }));
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledTimes(2));
    expect(onUpdateTask).toHaveBeenLastCalledWith(task.id, expect.objectContaining({ title: "再試行する変更" }));
    expect(screen.getByRole("status").textContent).toBe("");
    expect(props.onUpdateTask).toBe(onUpdateTask);
  });

  it("keeps edits blocked by an empty title visible and asks before discarding on exit", async () => {
    renderDrawer({ onUpdateTask: vi.fn().mockResolvedValue(false) });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("メモ"), { target: { value: "保存待ちのメモ" } });
    expect(screen.getByText("タスク名を入力すると保存します")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "タスク一覧へ戻る" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "変更が保存されていません" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "編集を続ける" }));
    expect(screen.getByDisplayValue("保存待ちのメモ")).toBeTruthy();
  });

  it("serializes a second edit made while an autosave is in progress", async () => {
    let resolveFirst!: (saved: boolean) => void;
    const onUpdateTask = vi.fn()
      .mockImplementationOnce(() => new Promise<boolean>((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce(true);
    renderDrawer({ onUpdateTask });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "一回目" } });
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "二回目" } });
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    resolveFirst(true);

    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledTimes(2));
    expect(onUpdateTask).toHaveBeenNthCalledWith(1, task.id, expect.objectContaining({ title: "一回目" }));
    expect(onUpdateTask).toHaveBeenNthCalledWith(2, task.id, expect.objectContaining({ title: "二回目" }));
  });

  it("does not send a save when the only title change trims back to the saved value", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "数学の復習 " } });
    await new Promise((resolve) => window.setTimeout(resolve, 600));

    expect(props.onUpdateTask).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("waits for title IME composition to finish before autosaving", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const titleInput = screen.getByLabelText("タスク名");
    fireEvent.compositionStart(titleInput);
    fireEvent.change(titleInput, { target: { value: "数学の" } });
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    expect(props.onUpdateTask).not.toHaveBeenCalled();

    fireEvent.compositionEnd(titleInput);
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 600)));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ title: "数学の" })));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
  });

  it("returns focus to the task row after returning from the dedicated editor", async () => {
    renderDrawer();
    const rowButton = screen.getByRole("button", { name: /数学の復習/, expanded: false });
    fireEvent.click(rowButton);
    fireEvent.click(screen.getByRole("button", { name: "タスク一覧へ戻る" }));
    await waitFor(() => expect((document.activeElement as HTMLElement).className).toBe("task-row__content"));
    expect(document.activeElement?.textContent).toContain("数学の復習");
  });

  it("keeps reminders out of the compact row and available in task details", () => {
    const reminderAt = new Date(`${addLocalDays(today, 1)}T09:30:00`).getTime();
    renderDrawer({
      tasks: [{ ...task, reminderAt }]
    });
    const taskButton = screen.getByRole("button", { name: /数学の復習/, expanded: false });
    expect(taskButton.textContent).not.toContain("通知");
    fireEvent.click(taskButton);
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    expect(screen.getByText("通知と繰り返し")).toBeTruthy();
  });

  it("completes a task and edits its details through named controls", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "数学の復習を完了" }));
    expect(props.onToggleTask).toHaveBeenCalledWith(task.id);

    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    fireEvent.click(screen.getByRole("button", { name: "数学の復習を詳細から完了" }));
    await waitFor(() => expect(props.onToggleTask).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("form", { name: "数学の復習の詳細" })).toBeNull());

    await waitFor(() => expect(screen.getByRole("button", { name: /数学の復習/, expanded: false })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    fireEvent.change(screen.getByLabelText("タスク名"), { target: { value: "数学Iの復習" } });
    fireEvent.change(screen.getByLabelText("見積もり"), { target: { value: "3" } });
    fireEvent.click(screen.getByText("通知と繰り返し"));
    chooseSelect(within(screen.getByRole("form", { name: "数学の復習の詳細" })), "繰り返し", "毎日");
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ title: "数学Iの復習", estimatedPomodoros: 3, repeatRule: { type: "daily", interval: 1 } })));
  });

  it("uses shared controls for task scheduling fields without changing saved values", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));

    const form = screen.getByRole("form", { name: "数学の復習の詳細" });
    const details = within(form);
    openAdvancedSettings(details);
    expect(form.querySelectorAll("select, input[type='date'], input[type='datetime-local']")).toHaveLength(0);
    chooseSelect(details, "プロジェクト", "なし");
    chooseSelect(details, "分類", "いつか");
    fireEvent.click(details.getByLabelText("期限"));
    fireEvent.click(within(details.getByRole("dialog", { name: "期限を選択" })).getByRole("button", { name: "7日後" }));
    fireEvent.click(screen.getByText("通知と繰り返し"));
    fireEvent.click(details.getByLabelText("リマインダー"));
    fireEvent.click(within(details.getByRole("dialog", { name: "リマインダーの日付を選択" })).getByRole("button", { name: "今日" }));
    fireEvent.change(details.getByLabelText("時"), { target: { value: "09" } });
    fireEvent.change(details.getByLabelText("分"), { target: { value: "30" } });
    chooseSelect(details, "繰り返し", "カスタム");
    fireEvent.change(screen.getByLabelText("繰り返し間隔"), { target: { value: "2" } });
    chooseSelect(details, "繰り返し単位", "週ごと");
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));

    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({
      projectId: null,
      bucket: "someday",
      dueDate: addLocalDays(today, 7),
      reminderAt: new Date(`${today}T09:30`).getTime(),
      repeatRule: { type: "weekly", interval: 2, weekdays: [new Date(`${addLocalDays(today, 7)}T00:00`).getDay()] }
    })));
  });

  it("starts the timer for a task only while the timer is idle", () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "数学の復習のタイマーを開始" }));
    expect(props.onStartTask).toHaveBeenCalledWith(task.id);
  });

  it("starts the timer directly from the task details", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: "数学の復習を詳細から開始" }));
    await waitFor(() => expect(props.onStartTask).toHaveBeenCalledWith(task.id));
  });

  it("keeps next-task actions out of the editor and still allows normal completion", async () => {
    const nextTask: TaskRecord = {
      ...task,
      id: "task-2",
      title: "英語の宿題",
      dueDate: addLocalDays(today, 1),
      estimatedPomodoros: 1,
      order: 1,
      updatedAt: 2
    };
    const props = renderDrawer({ tasks: [task, nextTask] });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    expect(screen.queryByRole("button", { name: "数学の復習を完了して英語の宿題を開始" })).toBeNull();
    expect(screen.queryByRole("button", { name: "英語の宿題の候補を詳細で見る" })).toBeNull();

    fireEvent.click(details.getByRole("button", { name: "数学の復習を詳細から完了" }));
    await waitFor(() => expect(props.onToggleTask).toHaveBeenCalledWith(task.id));
    expect(props.onStartTask).not.toHaveBeenCalled();
  });

  it("returns to the running timer instead of showing a disabled start for the active task", () => {
    const props = renderDrawer({ timerStatus: "running", activeTaskId: task.id });
    fireEvent.click(screen.getAllByRole("button", { name: "タイマーへ戻る" })[0]);
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onStartTask).not.toHaveBeenCalled();
  });

  it("returns to the running timer from the task details", async () => {
    const props = renderDrawer({ timerStatus: "running", activeTaskId: task.id });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: "数学の復習の詳細からタイマーへ戻る" }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(props.onStartTask).not.toHaveBeenCalled();
  });

  it("saves unsaved detail edits before completing a task", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    fireEvent.change(details.getByLabelText("タスク名"), { target: { value: "更新した数学" } });
    fireEvent.click(details.getByRole("button", { name: "数学の復習を詳細から完了" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ title: "更新した数学" })));
    expect(props.onToggleTask).toHaveBeenCalledWith(task.id);
    expect(vi.mocked(props.onUpdateTask).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(props.onToggleTask).mock.invocationCallOrder[0]);
  });

  it("shows every task in the current list when all is selected", () => {
    renderDrawer({
      tasks: [task, { ...task, id: "task-2", title: "国語の予習", note: "教科書を読む", order: 1 }]
    });
    const list = screen.getAllByLabelText("タスク一覧").at(-1);
    expect(list).toBeTruthy();
    expect(within(list as HTMLElement).getByText("数学の復習")).toBeTruthy();
    expect(within(list as HTMLElement).getByText("国語の予習")).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("groups today and overdue tasks together and excludes future tasks", () => {
    const overdueTask: TaskRecord = {
      ...task,
      id: "task-2",
      title: "英語の宿題",
      dueDate: addLocalDays(today, -1),
      estimatedPomodoros: 0,
      order: 1,
      updatedAt: 2
    };
    const reminderTask: TaskRecord = {
      ...task,
      id: "task-3",
      title: "理科の暗記",
      dueDate: addLocalDays(today, 1),
      reminderAt: new Date(`${addLocalDays(today, 1)}T21:30:00`).getTime(),
      estimatedPomodoros: 0,
      order: 2,
      updatedAt: 3
    };
    const plainTask: TaskRecord = {
      ...task,
      id: "task-4",
      title: "机を片づける",
      dueDate: today,
      estimatedPomodoros: 0,
      order: 3,
      updatedAt: 4
    };

    renderDrawer({
      tasks: [task, overdueTask, reminderTask, plainTask]
    });

    const list = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    expect(within(list).getByRole("region", { name: "期限切れ" })).toBeTruthy();
    expect(within(list).getByText("数学の復習")).toBeTruthy();
    expect(within(list).getByText("英語の宿題")).toBeTruthy();
    expect(within(list).getByText("机を片づける")).toBeTruthy();
    expect(within(list).queryByText("理科の暗記")).toBeNull();
  });

  it("opens the local productivity report", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "レポート" }));
    expect(screen.getByRole("heading", { name: "レポート" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "この期間の集中記録はありません" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "タスク一覧" })).toBeNull();
  });

  it("opens backup and restore from the header utility action with a count preview of current data", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "データ管理" }));
    expect(screen.getByRole("heading", { name: "バックアップと復元" })).toBeTruthy();
    expect(screen.getByText("タスク 1")).toBeTruthy();
    expect(screen.getByText("プロジェクト 1")).toBeTruthy();
    expect(screen.getByText("履歴 0")).toBeTruthy();
  });

  it("adds a subtask from the task details", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    fireEvent.click(screen.getByText("サブタスク"));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    fireEvent.change(details.getByLabelText("サブタスク名"), { target: { value: "例題を3問解く" } });
    fireEvent.click(details.getByRole("button", { name: "追加" }));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({ title: "例題を3問解く", parentTaskId: task.id, projectId: task.projectId })));
  });

  it("prevents duplicate subtask adds while preserving a newer title typed during the save", async () => {
    let resolveAdd: ((value: string | null) => void) | undefined;
    const onAddTask = vi.fn().mockImplementation(() => new Promise<string | null>((resolve) => { resolveAdd = resolve; }));
    renderDrawer({ onAddTask });
    fireEvent.click(screen.getByRole("button", { name: /^数学の復習/, expanded: false }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    fireEvent.click(screen.getByText("サブタスク"));
    const titleInput = screen.getByLabelText("サブタスク名");
    const addButton = screen.getByRole("button", { name: "追加" });
    fireEvent.change(titleInput, { target: { value: "最初の子タスク" } });

    fireEvent.click(addButton);
    fireEvent.click(addButton);
    await waitFor(() => expect(onAddTask).toHaveBeenCalledTimes(1));
    expect((addButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(titleInput, { target: { value: "次の子タスク" } });

    await act(async () => { resolveAdd?.("created-child"); });
    expect((titleInput as HTMLInputElement).value).toBe("次の子タスク");
    expect(onAddTask).toHaveBeenCalledTimes(1);
  });

  it("inherits the parent's edited project and bucket when adding a subtask immediately", async () => {
    const otherProject: ProjectRecord = { ...project, id: "project-2", name: "仕事", order: 1 };
    const props = renderDrawer({ projects: [project, otherProject] });
    fireEvent.click(screen.getByRole("button", { name: /^数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    chooseSelect(details, "プロジェクト", "仕事");
    chooseSelect(details, "分類", "いつか");
    fireEvent.click(details.getByText("サブタスク"));
    fireEvent.change(details.getByLabelText("サブタスク名"), { target: { value: "新しい子タスク" } });
    fireEvent.click(details.getByRole("button", { name: "追加" }));

    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ projectId: otherProject.id, bucket: "someday" })));
    await waitFor(() => expect(props.onAddTask).toHaveBeenCalledWith(expect.objectContaining({
      title: "新しい子タスク",
      parentTaskId: task.id,
      projectId: otherProject.id,
      bucket: "someday"
    })));
  });

  it("keeps a subtask checkbox separate from opening that subtask's details", async () => {
    const child = { ...task, id: "task-child", title: "例題を解く", parentTaskId: task.id, order: 1 };
    const props = renderDrawer({ tasks: [task, child] });
    fireEvent.click(screen.getByRole("button", { name: /^数学の復習/, expanded: false }));
    const parentDetails = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(parentDetails);
    fireEvent.click(parentDetails.getByRole("button", { name: "例題を解くを完了" }));
    await waitFor(() => expect(props.onToggleTask).toHaveBeenCalledWith(child.id));
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();

    fireEvent.click(parentDetails.getByRole("button", { name: "例題を解くの詳細を開く" }));
    expect(screen.getByRole("form", { name: "例題を解くの詳細" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "親タスク：数学の復習" })).toBeTruthy();
  });

  it("saves parent edits before opening a related subtask", async () => {
    const child = { ...task, id: "task-child", title: "例題を解く", parentTaskId: task.id, order: 1 };
    const props = renderDrawer({ tasks: [task, child] });
    fireEvent.click(screen.getByRole("button", { name: /^数学の復習/, expanded: false }));
    const parentDetails = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(parentDetails);
    fireEvent.change(parentDetails.getByLabelText("メモ"), { target: { value: "保存してから移動" } });
    fireEvent.click(parentDetails.getByRole("button", { name: "例題を解くの詳細を開く" }));

    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ note: "保存してから移動" })));
    await waitFor(() => expect(screen.getByRole("form", { name: "例題を解くの詳細" })).toBeTruthy());
  });

  it("stays on parent details when saving edits fails before related navigation", async () => {
    const child = { ...task, id: "task-child", title: "例題を解く", parentTaskId: task.id, order: 1 };
    const props = renderDrawer({ tasks: [task, child], onUpdateTask: vi.fn().mockResolvedValue(false) });
    fireEvent.click(screen.getByRole("button", { name: /^数学の復習/, expanded: false }));
    const parentDetails = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    fireEvent.change(parentDetails.getByLabelText("タスク名"), { target: { value: "保存に失敗する親" } });
    fireEvent.click(parentDetails.getByRole("button", { name: "例題を解くの詳細を開く" }));

    await waitFor(() => expect(screen.getByRole("dialog", { name: "変更が保存されていません" })).toBeTruthy());
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();
    expect(screen.queryByRole("form", { name: "例題を解くの詳細" })).toBeNull();
    expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ title: "保存に失敗する親" }));
  });

  it("supports nested detail history and direct navigation to a child's parent", () => {
    const child = { ...task, id: "task-child", title: "例題を解く", parentTaskId: task.id, order: 1 };
    const grandchild = { ...task, id: "task-grandchild", title: "問1を解く", parentTaskId: child.id, order: 2 };
    renderDrawer({ tasks: [task, child, grandchild] });
    fireEvent.click(screen.getByRole("button", { name: /^数学の復習/, expanded: false }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    fireEvent.click(screen.getByRole("button", { name: "例題を解くの詳細を開く" }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "例題を解くの詳細" })));
    fireEvent.click(screen.getByRole("button", { name: "問1を解くの詳細を開く" }));

    expect(screen.getByRole("form", { name: "問1を解くの詳細" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "親タスク：例題を解く" }));
    expect(screen.getByRole("form", { name: "例題を解くの詳細" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "数学の復習の詳細へ戻る" }));
    expect(screen.getByRole("form", { name: "数学の復習の詳細" })).toBeTruthy();
  });

  it("starts the timer from a subtask's details and shows completed subtasks in the completed list", () => {
    const child = { ...task, id: "task-child", title: "例題を解く", parentTaskId: task.id, order: 1 };
    const completedChild = { ...child, id: "task-child-done", title: "復習ノートを書く", status: "completed" as const, completedAt: Date.now(), order: 2 };
    const props = renderDrawer({ tasks: [task, child, completedChild] });
    fireEvent.click(screen.getByRole("button", { name: /例題を解く 集中回数/ }));
    fireEvent.click(within(screen.getByRole("form", { name: "例題を解くの詳細" })).getByRole("button", { name: "例題を解くを詳細から開始" }));
    expect(props.onStartTask).toHaveBeenCalledWith(child.id);

    fireEvent.click(screen.getByRole("button", { name: /^完了済み/ }));
    const completedList = screen.getAllByLabelText("タスク一覧").at(-1) as HTMLElement;
    expect(within(completedList).getByRole("button", { name: /復習ノートを書く 集中回数/ })).toBeTruthy();
  });

  it("saves a custom repeat interval", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    openAdvancedSettings(within(screen.getByRole("form", { name: "数学の復習の詳細" })));
    fireEvent.click(screen.getByText("通知と繰り返し"));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    chooseSelect(details, "繰り返し", "カスタム");
    fireEvent.change(details.getByLabelText("繰り返し間隔"), { target: { value: "2" } });
    chooseSelect(details, "繰り返し単位", "週ごと");
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ repeatRule: expect.objectContaining({ type: "weekly", interval: 2 }) })));
  });

  it("preserves an existing canonical repeat rule until the user edits repetition", async () => {
    const repeatingTask = {
      ...task,
      dueDate: "2026-01-31",
      repeatRule: { type: "monthly", interval: 1, day: 31 } as const
    };
    const props = renderDrawer({ tasks: [repeatingTask] });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    fireEvent.change(details.getByLabelText("タスク名"), { target: { value: "月末の復習" } });
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(repeatingTask.id, expect.objectContaining({ title: "月末の復習" })));
  });

  it("lets the user edit the due date from task details", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    fireEvent.click(details.getByLabelText("期限"));
    fireEvent.click(within(details.getByRole("dialog", { name: "期限を選択" })).getByRole("button", { name: "明日" }));
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ dueDate: addLocalDays(today, 1) })));
  });

  it("updates the reminder from task details", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    fireEvent.click(details.getByText("通知と繰り返し"));
    fireEvent.click(details.getByLabelText("リマインダー"));
    fireEvent.click(within(details.getByRole("dialog", { name: "リマインダーの日付を選択" })).getByRole("button", { name: "明日" }));
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ reminderAt: new Date(`${addLocalDays(today, 1)}T09:00:00`).getTime() })));
  });

  it("updates the estimated focus count from task details", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    fireEvent.change(details.getByLabelText("見積もり"), { target: { value: "4" } });
    expect((details.getByLabelText("見積もり") as HTMLInputElement).value).toBe("4");
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ estimatedPomodoros: 4 })));
  });

  it("syncs detail quick presets into the date, bucket, estimate, and saved patch", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);

    const inSevenDays = details.getByRole("button", { name: "7日後" });
    fireEvent.click(inSevenDays);
    expect(inSevenDays.getAttribute("aria-pressed")).toBe("true");
    const expectedMonth = Number(addLocalDays(today, 7).slice(5, 7));
    expect(details.getByLabelText("期限").textContent).toContain(`${expectedMonth}月`);
    expect(details.getByLabelText("分類").textContent).toContain("通常");

    fireEvent.click(details.getByRole("button", { name: "3回以上を設定" }));
    const dial = details.getByRole("listbox", { name: "予定ポモドーロの回数" });
    fireEvent.scroll(dial, { target: { scrollLeft: 48 } });
    expect(within(dial).getByRole("option", { name: "4" }).getAttribute("aria-selected")).toBe("true");
    expect((details.getByLabelText("見積もり") as HTMLInputElement).value).toBe("4");

    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ dueDate: addLocalDays(today, 7), estimatedPomodoros: 4 })));
  });

  it("sets someday from the detail quick preset and clears the date before saving", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    const someday = details.getByRole("button", { name: "いつか" });
    fireEvent.click(someday);
    expect(someday.getAttribute("aria-pressed")).toBe("true");
    expect(details.getByLabelText("期限").textContent).toContain("日付を選択");
    expect(details.getByLabelText("分類").textContent).toContain("いつか");
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ dueDate: null, bucket: "someday" })));
  });

  it("saves priority detail changes from the top save action", async () => {
    const props = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);

    fireEvent.click(details.getByLabelText("期限"));
    fireEvent.click(within(details.getByRole("dialog", { name: "期限を選択" })).getByRole("button", { name: "明日" }));
    fireEvent.change(details.getByLabelText("見積もり"), { target: { value: "4" } });
    fireEvent.click(details.getByRole("radio", { name: "高" }));
    fireEvent.click(details.getByText("通知と繰り返し"));
    fireEvent.click(details.getByLabelText("リマインダー"));
    fireEvent.click(within(details.getByRole("dialog", { name: "リマインダーの日付を選択" })).getByRole("button", { name: "明日" }));
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));

    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({
      dueDate: addLocalDays(today, 1),
      estimatedPomodoros: 4,
      priority: "high",
      reminderAt: new Date(`${addLocalDays(today, 1)}T09:00:00`).getTime()
    })));
  });

  it("edits tags from task details", async () => {
    const props = renderDrawer({ tasks: [{ ...task, tags: ["復習"] }] });
    fireEvent.click(screen.getByRole("button", { name: /数学の復習/, expanded: false }));
    const details = within(screen.getByRole("form", { name: "数学の復習の詳細" }));
    openAdvancedSettings(details);
    fireEvent.change(details.getByLabelText("新しいタグ名"), { target: { value: "重要" } });
    fireEvent.click(details.getByRole("button", { name: "タグを追加" }));
    fireEvent.submit(screen.getByRole("form", { name: "数学の復習の詳細" }));
    await waitFor(() => expect(props.onUpdateTask).toHaveBeenCalledWith(task.id, expect.objectContaining({ tags: ["復習", "重要"] })));
  });

  it("exposes a storage failure without hiding the existing timer application", () => {
    renderDrawer({ storageAvailable: false, tasks: [] });
    expect(screen.getByRole("status").textContent).toContain("タスク保存を利用できません");
    expect((screen.getByLabelText("新しいタスク") as HTMLInputElement).disabled).toBe(true);
  });
});
