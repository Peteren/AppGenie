import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || String(error || '发生未知界面异常'),
    }
  }

  componentDidCatch(error, info) {
    try {
      console.error('[MyAppMG ErrorBoundary]', error, info)
    } catch {}
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-[100dvh] flex items-center justify-center p-5"
          style={{ backgroundColor: 'var(--canvas)', color: 'var(--ink)' }}
        >
          <div className="ui-card w-full max-w-md p-6 space-y-4 text-center">
            <div className="text-3xl">🛠️</div>
            <h2 className="text-base font-bold m-0">页面刚刚遇到一点小异常</h2>
            <p className="text-xs leading-relaxed m-0 break-words" style={{ color: 'var(--ink-secondary)' }}>
              你的数据与后台服务完全安全，未受任何影响。错误信息：{this.state.message}
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRecover}
                className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                立即恢复界面
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
              >
                刷新重载
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
